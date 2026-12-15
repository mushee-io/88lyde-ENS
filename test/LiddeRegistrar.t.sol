// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeRegistrar} from "../src/LiddeRegistrar.sol";
import {Namehash} from "../src/libraries/Namehash.sol";

interface VmRegistrar {
    function warp(uint256 timestamp) external;
    function prank(address sender) external;
    function expectRevert(bytes4 selector) external;
    function deal(address account, uint256 balance) external;
    function chainId(uint256 newChainId) external;
}

contract LiddeRegistrarTest {
    VmRegistrar private constant vm = VmRegistrar(address(uint160(uint256(keccak256("hevm cheat code")))));
    address private constant ALICE = address(0xa11ce);
    address private constant BOB = address(0xb0b);
    address private constant EVE = address(0xe11e);
    bytes32 private constant SECRET = keccak256("local-test-only-secret");
    uint256 private constant YEAR = 365 days;
    LiddeRegistry private registry;
    LiddeRegistrar private registrar;

    function setUp() public {
        vm.warp(100 days);
        registry = new LiddeRegistry(address(this));
        registrar = new LiddeRegistrar(registry);
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), address(registrar));
        registrar.activate();
    }

    function _commit(address who, string memory label, uint256 duration, bytes32 secret)
        private returns (bytes32 commitment)
    {
        commitment = registrar.makeCommitment(label, who, duration, secret);
        vm.prank(who);
        registrar.commit(commitment);
    }

    function _register(address who, string memory label, bytes32 secret) private returns (bytes32) {
        _commit(who, label, YEAR, secret);
        vm.warp(block.timestamp + registrar.MIN_COMMIT_AGE());
        vm.prank(who);
        return registrar.register(label, YEAR, secret);
    }

    function testRegistrationAndCustody() public {
        require(registrar.available("alice"), "initial availability");
        bytes32 node = _register(ALICE, "alice", SECRET);
        require(!registrar.available("alice"), "duplicate available");
        require(registrar.ownerOf(node) == ALICE, "holder");
        require(registrar.addr(node) == ALICE, "default record");
        require(registry.owner(node) == address(registrar), "custodian");
        require(registry.resolver(node) == address(registrar), "resolver");
        (address holder, uint256 expires,) = registrar.leases(node);
        require(holder == ALICE && expires == block.timestamp + YEAR, "lease");
    }

    function testActivationRequiresDelegation() public {
        LiddeRegistrar fresh = new LiddeRegistrar(registry);
        vm.expectRevert(LiddeRegistrar.NamespaceInactive.selector);
        fresh.activate();
        vm.expectRevert(LiddeRegistrar.AlreadyActivated.selector);
        registrar.activate();
    }

    function testRevealWithoutCommit() public {
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testMinimumCommitAgeBoundary() public {
        _commit(ALICE, "alice", YEAR, SECRET);
        vm.warp(block.timestamp + 59 seconds);
        vm.expectRevert(LiddeRegistrar.CommitmentTooNew.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
        vm.warp(block.timestamp + 1);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testMaximumCommitAgeBoundaryAndReplacement() public {
        bytes32 c = _commit(ALICE, "alice", YEAR, SECRET);
        vm.warp(block.timestamp + registrar.MAX_COMMIT_AGE());
        vm.expectRevert(LiddeRegistrar.CommitmentExpired.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
        vm.prank(ALICE);
        registrar.commit(c);
        vm.warp(block.timestamp + registrar.MIN_COMMIT_AGE());
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testDuplicateCommitCannotResetAge() public {
        bytes32 c = _commit(ALICE, "alice", YEAR, SECRET);
        vm.warp(block.timestamp + 30);
        vm.expectRevert(LiddeRegistrar.CommitmentExists.selector);
        vm.prank(ALICE);
        registrar.commit(c);
        vm.warp(block.timestamp + 30);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testCopiedCommitmentCannotBlockOrSteal() public {
        bytes32 c = _commit(ALICE, "alice", YEAR, SECRET);
        vm.prank(EVE);
        registrar.commit(c);
        vm.warp(block.timestamp + 60);
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(EVE);
        registrar.register("alice", YEAR, SECRET);
        vm.prank(ALICE);
        bytes32 node = registrar.register("alice", YEAR, SECRET);
        require(registrar.ownerOf(node) == ALICE, "stolen");
    }

    function testCommitBindsLabelDurationAndSecret() public {
        _commit(ALICE, "alice", YEAR, SECRET);
        vm.warp(block.timestamp + 60);
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(ALICE);
        registrar.register("other", YEAR, SECRET);
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(ALICE);
        registrar.register("alice", 2 * YEAR, SECRET);
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, bytes32(uint256(1)));
    }

    function testCommitDomainSeparation() public {
        bytes32 c = registrar.makeCommitment("alice", ALICE, YEAR, SECRET);
        LiddeRegistrar other = new LiddeRegistrar(registry);
        require(c != other.makeCommitment("alice", ALICE, YEAR, SECRET), "contract replay");
        vm.chainId(block.chainid + 1);
        require(c != registrar.makeCommitment("alice", ALICE, YEAR, SECRET), "chain replay");
    }

    function testSuccessfulRevealConsumesCommit() public {
        bytes32 c = registrar.makeCommitment("alice", ALICE, YEAR, SECRET);
        _register(ALICE, "alice", SECRET);
        (, bool exists) = registrar.commitments(ALICE, c);
        require(!exists, "not consumed");
        vm.expectRevert(LiddeRegistrar.MissingCommitment.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testCompetingRegistrationCannotOverwrite() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        _commit(BOB, "alice", YEAR, SECRET);
        vm.warp(block.timestamp + 60);
        vm.expectRevert(LiddeRegistrar.NameUnavailable.selector);
        vm.prank(BOB);
        registrar.register("alice", YEAR, SECRET);
        require(registrar.ownerOf(node) == ALICE, "overwritten");
    }

    function testUnauthorizedWritesAndRawRegistryBypass() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.setAddr(node, BOB);
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.transfer(node, BOB);
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.renew("alice", YEAR);
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        vm.prank(ALICE);
        registry.setOwner(node, BOB);
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        vm.prank(ALICE);
        registry.setResolver(node, BOB);
        bytes32 root = registrar.root();
        vm.expectRevert(LiddeRegistry.Unauthorized.selector);
        vm.prank(ALICE);
        registry.setSubnodeOwner(root, Namehash.labelhash("alice"), BOB);
    }

    function testTransferClearsRecordsAndRevokesOldOwner() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        vm.prank(ALICE);
        registrar.setAddr(node, EVE);
        vm.prank(ALICE);
        registrar.transfer(node, BOB);
        require(registrar.ownerOf(node) == BOB && registrar.addr(node) == address(0), "transfer");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(ALICE);
        registrar.setAddr(node, ALICE);
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        vm.prank(BOB);
        registrar.setAddr(node, BOB);
        require(registrar.addr(node) == BOB, "new record");
    }

    function testZeroAndSelfTransferRejected() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        vm.expectRevert(LiddeRegistrar.ZeroOwner.selector);
        vm.prank(ALICE);
        registrar.transfer(node, address(0));
        vm.expectRevert(LiddeRegistrar.NoChange.selector);
        vm.prank(ALICE);
        registrar.transfer(node, ALICE);
    }

    function testExpiryGraceAndRenewal() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        (, uint256 expiry,) = registrar.leases(node);
        vm.warp(expiry - 1);
        require(registrar.addr(node) == ALICE, "early expiry");
        vm.warp(expiry);
        require(registrar.ownerOf(node) == address(0) && registrar.addr(node) == address(0), "expired identity");
        require(!registrar.available("alice"), "grace not reserved");
        vm.expectRevert(LiddeRegistrar.LeaseInactive.selector);
        vm.prank(ALICE);
        registrar.setAddr(node, BOB);
        vm.expectRevert(LiddeRegistrar.LeaseInactive.selector);
        vm.prank(ALICE);
        registrar.transfer(node, BOB);
        vm.warp(expiry + registrar.GRACE_PERIOD() - 1);
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        (, uint256 newExpiry,) = registrar.leases(node);
        require(newExpiry == expiry + YEAR && registrar.addr(node) == ALICE, "renewal");
    }

    function testGraceEndReregistrationClearsOldAuthority() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        vm.prank(ALICE);
        registrar.setAddr(node, EVE);
        (, uint256 expiry,) = registrar.leases(node);
        uint256 release = expiry + registrar.GRACE_PERIOD();
        vm.warp(release - 60);
        _commit(BOB, "alice", YEAR, SECRET);
        vm.warp(release);
        require(registrar.available("alice"), "not released");
        vm.expectRevert(LiddeRegistrar.LeaseInactive.selector);
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        vm.prank(BOB);
        require(registrar.register("alice", YEAR, SECRET) == node, "changed node");
        require(registrar.ownerOf(node) == BOB && registrar.addr(node) == BOB, "stale lease");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(ALICE);
        registrar.setAddr(node, ALICE);
    }

    function testActiveRenewalAndMaximumHorizon() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        (, uint256 expiry,) = registrar.leases(node);
        vm.prank(ALICE);
        registrar.renew("alice", 4 * YEAR);
        (, uint256 extended,) = registrar.leases(node);
        require(extended == expiry + 4 * YEAR, "active renewal");
        vm.expectRevert(LiddeRegistrar.InvalidDuration.selector);
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
    }

    function testNamespaceRevocationFailsClosedEvenAfterReturn() public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), BOB);
        require(!registrar.namespaceActive() && !registrar.available("other"), "active after revocation");
        require(registrar.addr(node) == address(0) && registrar.ownerOf(node) == address(0), "stale identity");
        vm.expectRevert(LiddeRegistrar.NamespaceInactive.selector);
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), address(registrar));
        require(!registrar.namespaceActive() && registrar.addr(node) == address(0), "revived");
    }

    function testLabelValidationAndDuration() public {
        require(registrar.validLabel("a-1"), "valid");
        require(!registrar.validLabel("ab"), "short");
        require(!registrar.validLabel("Alice"), "uppercase");
        require(!registrar.validLabel("-abc") && !registrar.validLabel("abc-"), "edge hyphen");
        require(!registrar.validLabel("a.b") && !registrar.validLabel("a b"), "invalid punctuation");
        require(!registrar.validLabel(unicode"café"), "non ASCII");
        require(!registrar.validLabel("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), "long");
        vm.expectRevert(LiddeRegistrar.InvalidLabel.selector);
        registrar.nodeFor("Alice");
        vm.expectRevert(LiddeRegistrar.InvalidDuration.selector);
        registrar.makeCommitment("alice", ALICE, YEAR - 1, SECRET);
        vm.expectRevert(LiddeRegistrar.InvalidDuration.selector);
        registrar.makeCommitment("alice", ALICE, 5 * YEAR + 1, SECRET);
        vm.expectRevert(LiddeRegistrar.InvalidSecret.selector);
        registrar.makeCommitment("alice", ALICE, YEAR, bytes32(0));
    }

    function testNonpayableRegistrationAndNoReceive() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(registrar).call{value: 1 wei}("");
        require(!ok, "accepted direct payment");
        (ok,) = address(registrar).call{value: 1 wei}(
            abi.encodeCall(registrar.register, ("alice", YEAR, SECRET))
        );
        require(!ok, "accepted registration payment");
        require(address(registrar).balance == 0, "balance");
    }

    function testFuzzRecordUpdates(address value) public {
        bytes32 node = _register(ALICE, "alice", SECRET);
        vm.prank(ALICE);
        registrar.setAddr(node, value);
        require(registrar.addr(node) == value, "record");
    }

    function testFuzzDuration(uint256 raw) public {
        uint256 duration = YEAR + raw % (4 * YEAR + 1);
        _commit(ALICE, "alice", duration, SECRET);
        vm.warp(block.timestamp + 60);
        vm.prank(ALICE);
        bytes32 node = registrar.register("alice", duration, SECRET);
        (, uint256 expires,) = registrar.leases(node);
        require(expires == block.timestamp + duration, "duration");
    }
}
