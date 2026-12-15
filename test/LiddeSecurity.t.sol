// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeRegistrar} from "../src/LiddeRegistrar.sol";
import {Namehash} from "../src/libraries/Namehash.sol";

interface SecurityVm {
    function prank(address sender) external;
    function warp(uint256 time) external;
    function expectRevert(bytes4 selector) external;
}
contract LiddeSecurityTest {
    SecurityVm private constant vm = SecurityVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    LiddeRegistry private registry;
    LiddeRegistrar private registrar;
    address private constant ALICE = address(0xa11ce);
    address private constant BOB = address(0xb0b);
    bytes32 private constant SECRET = keccak256("local-security-test");
    uint256 private constant YEAR = 365 days;
    function setUp() public {
        vm.warp(100 days);
        registry = new LiddeRegistry(address(this));
        registrar = new LiddeRegistrar(registry);
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), address(registrar));
        registrar.activate();
    }
    function testRootTwoStepHandover() public {
        vm.expectRevert(LiddeRegistry.RootHandoverRequired.selector);
        registry.setOwner(bytes32(0), ALICE);
        registry.proposeRootOwner(ALICE);
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        vm.prank(BOB);
        registry.acceptRootOwner();
        registry.cancelRootOwner();
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        vm.prank(ALICE);
        registry.acceptRootOwner();
        registry.proposeRootOwner(ALICE);
        vm.prank(ALICE);
        registry.acceptRootOwner();
        require(registry.owner(bytes32(0)) == ALICE, "root handover");
        require(registry.pendingRootOwner() == address(0), "pending");
        require(registrar.namespaceActive(), "namespace disrupted");
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        registry.proposeRootOwner(BOB);
    }
    function testCommitmentCleanupAndIsolation() public {
        bytes32 c = registrar.makeCommitment("alice", ALICE, YEAR, SECRET);
        vm.prank(ALICE);
        registrar.commit(c);
        vm.expectRevert(LiddeRegistrar.CommitmentStillLive.selector);
        vm.prank(BOB);
        registrar.pruneExpiredCommitment(ALICE,c);
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(BOB);
        registrar.cancelCommitment(c);
        vm.prank(ALICE);
        registrar.cancelCommitment(c);
        (,bool exists)=registrar.commitments(ALICE,c);
        require(!exists,"not removed");
        vm.prank(ALICE);
        registrar.commit(c);
        vm.warp(block.timestamp + 1 days);
        vm.prank(BOB);
        registrar.pruneExpiredCommitment(ALICE,c);
        (,exists)=registrar.commitments(ALICE,c);
        require(!exists,"expired not removed");
    }
    function testCannotTransferToProtocolCustodians() public {
        bytes32 c=registrar.makeCommitment("alice",ALICE,YEAR,SECRET);
        vm.prank(ALICE);
        registrar.commit(c);
        vm.warp(block.timestamp+60);
        vm.prank(ALICE);
        bytes32 n=registrar.register("alice",YEAR,SECRET);
        vm.expectRevert(LiddeRegistrar.InvalidRecipient.selector);
        vm.prank(ALICE);
        registrar.transfer(n,address(registry));
        vm.expectRevert(LiddeRegistrar.InvalidRecipient.selector);
        vm.prank(ALICE);
        registrar.transfer(n,address(registrar));
        require(registrar.ownerOf(n)==ALICE,"ownership changed");
    }
}
contract LifecycleHandler {
    SecurityVm private constant vm = SecurityVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    LiddeRegistrar public immutable registrar;
    uint256 private nonce;
    uint256 private constant YEAR=365 days;
    constructor(LiddeRegistrar r){registrar=r;}
    function label(uint256 n) public pure returns(string memory){return n%3==0?"alpha":n%3==1?"bravo":"charlie";}
    function actor(uint256 n) public pure returns(address){return n%2==0?address(0xa11ce):address(0xb0b);}
    function registerName(uint256 n,uint256 a) external {
        string memory l=label(n); if(!registrar.available(l))return;
        address who=actor(a);
        bytes32 secret=keccak256(abi.encode(++nonce,n,a));
        bytes32 c=registrar.makeCommitment(l,who,YEAR,secret);
        vm.prank(who);registrar.commit(c);
        vm.warp(block.timestamp+60);
        vm.prank(who);registrar.register(l,YEAR,secret);
    }
    function advance(uint32 seconds_) external {vm.warp(block.timestamp+uint256(seconds_)%(400 days+1));}
    function renewName(uint256 n) external {
        string memory l=label(n);bytes32 node=registrar.nodeFor(l);
        (address who,uint256 expiry,)=registrar.leases(node);
        if(who==address(0)||block.timestamp>=expiry+30 days||expiry+YEAR>block.timestamp+5*YEAR)return;
        vm.prank(who);registrar.renew(l,YEAR);
    }
    function transferName(uint256 n) external {
        bytes32 node=registrar.nodeFor(label(n));address who=registrar.ownerOf(node);
        if(who==address(0))return;
        vm.prank(who);registrar.transfer(node,who==actor(0)?actor(1):actor(0));
    }
    function setPrimary(uint256 n) external {
        string memory l=label(n);bytes32 node=registrar.nodeFor(l);address who=registrar.ownerOf(node);
        if(who==address(0))return;
        vm.prank(who);registrar.setAddr(node,who);
        vm.prank(who);registrar.setReverse(l);
    }
    function changeRecord(uint256 n,uint256 a) external {
        bytes32 node=registrar.nodeFor(label(n));address who=registrar.ownerOf(node);
        if(who==address(0))return;
        vm.prank(who);registrar.setAddr(node,a%3==0?address(0):actor(a));
    }
}
contract LiddeLifecycleInvariantTest {
    LiddeRegistry private registry;
    LiddeRegistrar private registrar;
    LifecycleHandler private handler;
    function setUp() public {
        registry=new LiddeRegistry(address(this));
        registrar=new LiddeRegistrar(registry);
        registry.setSubnodeOwner(bytes32(0),Namehash.labelhash("very"),address(registrar));
        registrar.activate();
        handler=new LifecycleHandler(registrar);
    }
    function targetContracts() external view returns(address[] memory targets){
        targets=new address[](1);targets[0]=address(handler);
    }
    function invariant_LeaseCustodyAndExpiry() external view {
        require(registrar.namespaceActive(),"namespace");
        for(uint256 i;i<3;++i){
            string memory l=handler.label(i);bytes32 node=registrar.nodeFor(l);
            (address who,uint256 expiry,address record)=registrar.leases(node);
            bool live=who!=address(0)&&block.timestamp<expiry;
            require(registrar.ownerOf(node)==(live?who:address(0)),"effective holder");
            require(registrar.addr(node)==(live?record:address(0)),"effective record");
            require(registrar.available(l)==(who==address(0)||block.timestamp>=expiry+30 days),"availability");
            if(who!=address(0)){require(registry.owner(node)==address(registrar),"custody");require(registry.resolver(node)==address(registrar),"resolver");}
        }
    }
    function invariant_ReverseNamesMatchLiveOwnerAndRecord() external view {
        for(uint256 i;i<2;++i){
            address who=handler.actor(i);string memory name=registrar.reverseName(who);
            if(bytes(name).length==0)continue;
            bool matched;
            for(uint256 j;j<3;++j){
                string memory l=handler.label(j);bytes32 node=registrar.nodeFor(l);
                if(keccak256(bytes(name))==keccak256(bytes(string.concat(l,".very")))){
                    require(registrar.ownerOf(node)==who&&registrar.addr(node)==who,"invalid primary");matched=true;
                }
            }
            require(matched,"unexpected name");
        }
    }
    function invariant_NoCollectedFunds() external view {
        require(address(registry).balance==0&&address(registrar).balance==0,"unexpected balance");
    }
}
