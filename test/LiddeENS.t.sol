// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeResolver} from "../src/LiddeResolver.sol";
import {Namehash} from "../src/libraries/Namehash.sol";

contract Actor {
    function callTarget(address target, bytes calldata data) external returns (bool ok) {
        (ok,) = target.call(data);
    }
}

contract LiddeENSTest {
    LiddeRegistry private registry;
    LiddeResolver private resolver;
    Actor private stranger;
    bytes32 private very;
    bytes32 private alice;

    function setUp() public {
        registry = new LiddeRegistry(address(this));
        resolver = new LiddeResolver(registry);
        stranger = new Actor();
        very = registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), address(this));
        alice = registry.setSubnodeOwner(very, Namehash.labelhash("alice"), address(this));
        registry.setResolver(alice, address(resolver));
    }

    function testNamehash() public view {
        require(very == Namehash.veryRoot(), "root mismatch");
        require(alice == Namehash.child(very, keccak256(bytes("alice"))), "node mismatch");
    }

    function testResolveAndClear() public {
        resolver.setAddr(alice, address(0x1234));
        require(resolver.addr(alice) == address(0x1234), "incorrect resolution");
        resolver.setAddr(alice, address(0));
        require(resolver.addr(alice) == address(0), "record not cleared");
    }

    function testUnauthorizedChanges() public {
        require(!stranger.callTarget(address(registry), abi.encodeCall(registry.setOwner, (alice, address(stranger)))), "owner changed");
        require(!stranger.callTarget(address(registry), abi.encodeCall(registry.setResolver, (alice, address(0)))), "resolver changed");
        require(!stranger.callTarget(address(registry), abi.encodeCall(registry.setSubnodeOwner, (very, Namehash.labelhash("bob"), address(stranger)))), "subnode created");
        require(!stranger.callTarget(address(resolver), abi.encodeCall(resolver.setAddr, (alice, address(stranger)))), "record changed");
    }

    function testTransferInvalidatesRecordsEvenOnReturn() public {
        resolver.setAddr(alice, address(0x1234));
        uint256 beforeEpoch = registry.epoch(alice);
        registry.setOwner(alice, address(stranger));
        require(registry.resolver(alice) == address(0), "resolver not reset");
        require(resolver.addr(alice) == address(0), "old record exposed");
        require(registry.epoch(alice) == beforeEpoch + 1, "epoch not advanced");
        require(stranger.callTarget(address(registry), abi.encodeCall(registry.setOwner, (alice, address(this)))), "transfer back failed");
        registry.setResolver(alice, address(resolver));
        require(resolver.addr(alice) == address(0), "stale record revived");
    }

    function testParentReassignmentPrototype() public {
        registry.setSubnodeOwner(very, Namehash.labelhash("alice"), address(stranger));
        require(registry.owner(alice) == address(stranger), "parent authority missing");
    }

    function testZeroOwnerRejected() public {
        (bool ok,) = address(registry).call(abi.encodeCall(registry.setOwner, (alice, address(0))));
        require(!ok, "zero owner accepted");
    }

    function testUnselectedResolverCannotWrite() public {
        registry.setResolver(alice, address(0));
        (bool ok,) = address(resolver).call(abi.encodeCall(resolver.setAddr, (alice, address(0x1234))));
        require(!ok, "unselected resolver wrote");
    }

    function testFuzzResolve(address value) public {
        resolver.setAddr(alice, value);
        require(resolver.addr(alice) == value, "fuzz mismatch");
    }

    function testFuzzChildHash(bytes32 label) public {
        bytes32 node = registry.setSubnodeOwner(very, label, address(this));
        require(node == Namehash.child(very, label), "wrong node");
        require(registry.owner(node) == address(this), "wrong owner");
    }
}
