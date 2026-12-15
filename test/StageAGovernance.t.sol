// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeRegistrar} from "../src/LiddeRegistrar.sol";
import {Namehash} from "../src/libraries/Namehash.sol";
interface StageAVm {function prank(address) external;function expectRevert(bytes4) external;}
/// Test fixture only. Not an audited or production multisig.
contract StageAThresholdFixture {
    error Unauthorized();error Threshold();error AlreadyExecuted();error CallFailed();
    mapping(address=>bool) public signer;
    mapping(bytes32=>mapping(address=>bool)) public approved;
    mapping(bytes32=>uint256) public count;
    mapping(bytes32=>bool) public executed;
    constructor(address a,address b,address c){require(a!=b&&a!=c&&b!=c&&a!=address(0)&&b!=address(0)&&c!=address(0));signer[a]=true;signer[b]=true;signer[c]=true;}
    function digest(address target,bytes calldata data,uint256 nonce) public view returns(bytes32){return keccak256(abi.encode(block.chainid,address(this),target,data,nonce));}
    function approve(address target,bytes calldata data,uint256 nonce) external {
        if(!signer[msg.sender])revert Unauthorized();
        bytes32 id=digest(target,data,nonce);if(executed[id])revert AlreadyExecuted();
        if(!approved[id][msg.sender]){approved[id][msg.sender]=true;++count[id];}
    }
    function execute(address target,bytes calldata data,uint256 nonce) external {
        if(!signer[msg.sender])revert Unauthorized();
        bytes32 id=digest(target,data,nonce);if(executed[id])revert AlreadyExecuted();if(count[id]<2)revert Threshold();
        executed[id]=true;(bool ok,)=target.call(data);if(!ok)revert CallFailed();
    }
}
contract StageAGovernanceTest {
    StageAVm private constant vm=StageAVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant A=address(0xa1);address constant B=address(0xb1);address constant C=address(0xc1);address constant X=address(0xe1);
    function testSeparateThresholdGovernanceRehearsal() external {
        LiddeRegistry registry=new LiddeRegistry(address(this));LiddeRegistrar registrar=new LiddeRegistrar(registry);
        registry.setSubnodeOwner(bytes32(0),Namehash.labelhash("very"),address(registrar));registrar.activate();
        StageAThresholdFixture root=new StageAThresholdFixture(A,B,C);
        StageAThresholdFixture policy=new StageAThresholdFixture(address(0xa2),address(0xb2),address(0xc2));
        registry.proposeRootOwner(address(root));registrar.proposePolicyAdmin(address(policy));
        bytes memory data=abi.encodeCall(registry.acceptRootOwner,());
        vm.prank(A);root.approve(address(registry),data,0);
        vm.prank(A);root.approve(address(registry),data,0);
        vm.expectRevert(StageAThresholdFixture.Threshold.selector);vm.prank(A);root.execute(address(registry),data,0);
        vm.expectRevert(StageAThresholdFixture.Unauthorized.selector);vm.prank(X);root.approve(address(registry),data,0);
        vm.prank(B);root.approve(address(registry),data,0);
        vm.expectRevert(StageAThresholdFixture.Threshold.selector);vm.prank(A);root.execute(address(registry),data,1);
        vm.prank(A);root.execute(address(registry),data,0);
        vm.expectRevert(StageAThresholdFixture.AlreadyExecuted.selector);vm.prank(A);root.execute(address(registry),data,0);
        require(registry.owner(bytes32(0))==address(root),"root handover");
        data=abi.encodeCall(registrar.acceptPolicyAdmin,());
        vm.prank(address(0xa2));policy.approve(address(registrar),data,0);
        vm.prank(address(0xb2));policy.approve(address(registrar),data,0);
        vm.prank(address(0xa2));policy.execute(address(registrar),data,0);
        require(registrar.policyAdmin()==address(policy)&&registrar.namespaceActive(),"policy handover");
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);registry.proposeRootOwner(X);
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);registrar.setPricing(3,2,1);
        data=abi.encodeCall(registrar.setPricing,(3,2,1));
        vm.prank(address(0xa2));policy.approve(address(registrar),data,1);
        vm.prank(address(0xb2));policy.approve(address(registrar),data,1);
        vm.prank(address(0xa2));policy.execute(address(registrar),data,1);
        (uint256 q,)=registrar.quote("alice",365 days);require(q==1,"policy action");
        require(address(registrar).balance==0&&address(registry).balance==0,"funds");
    }
}
