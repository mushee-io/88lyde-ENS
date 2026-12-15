// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeRegistrar} from "../src/LiddeRegistrar.sol";
import {Namehash} from "../src/libraries/Namehash.sol";

// Test-only governance actor, not a multisig or production wallet.
contract BootstrapAcceptanceActor {
    function acceptRoot(LiddeRegistry registry) external {
        registry.acceptRootOwner();
    }

    function acceptPolicy(LiddeRegistrar registrar) external {
        registrar.acceptPolicyAdmin();
    }
}

// Test-only creation bytecode for eth_call simulation; NEVER broadcast to a public network.
// All nested creations, state changes and events are discarded by the public RPC simulation.
contract VeryBootstrapProbe {
    constructor() {
        LiddeRegistry registry = new LiddeRegistry(address(this));
        LiddeRegistrar registrar = new LiddeRegistrar(registry);
        bytes32 root = Namehash.veryRoot();
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), address(registrar));
        registrar.activate();
        require(registrar.namespaceActive(), "namespace inactive");
        require(registry.owner(root) == address(registrar), "namespace owner");
        require(registrar.policyAdmin() == address(this), "policy owner");
        require(registrar.available("alice") && !registrar.available("admin"), "availability");
        (uint256 quote, uint256 version) = registrar.quote("alice", 365 days);
        require(quote == 1 ether && version == 1, "quote");
        BootstrapAcceptanceActor rootActor = new BootstrapAcceptanceActor();
        BootstrapAcceptanceActor policyActor = new BootstrapAcceptanceActor();
        registry.proposeRootOwner(address(rootActor));
        rootActor.acceptRoot(registry);
        registrar.proposePolicyAdmin(address(policyActor));
        policyActor.acceptPolicy(registrar);
        require(registry.owner(bytes32(0)) == address(rootActor), "root handover");
        require(registrar.policyAdmin() == address(policyActor), "policy handover");
        require(registry.pendingRootOwner() == address(0), "pending root");
        require(registrar.pendingPolicyAdmin() == address(0), "pending policy");
        require(registrar.namespaceActive(), "namespace disrupted");
        require(address(registry).balance == 0 && address(registrar).balance == 0, "unexpected value");
    }

    function marker() external pure returns (bytes32) {
        return keccak256("LIDDE ENS local bootstrap probe v1");
    }
}

contract VeryBootstrapProbeTest {
    function testCompleteBootstrapAndGovernanceHandover() external {
        VeryBootstrapProbe probe = new VeryBootstrapProbe();
        require(probe.marker() == keccak256("LIDDE ENS local bootstrap probe v1"), "probe failed");
    }
}
