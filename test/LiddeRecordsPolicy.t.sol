// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {LiddeRegistry} from "../src/LiddeRegistry.sol";
import {LiddeRegistrar} from "../src/LiddeRegistrar.sol";
import {Namehash} from "../src/libraries/Namehash.sol";

interface VmRecords {
    function warp(uint256 timestamp) external;
    function prank(address sender) external;
    function expectRevert(bytes4 selector) external;
    function deal(address account, uint256 balance) external;
}

contract LiddeRecordsPolicyTest {
    VmRecords private constant vm = VmRecords(address(uint160(uint256(keccak256("hevm cheat code")))));
    address private constant ALICE = address(0xa11ce);
    address private constant BOB = address(0xb0b);
    bytes32 private constant SECRET = keccak256("local-test-only-phase-iii");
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

    function _commit(address who, string memory label) private {
        bytes32 c = registrar.makeCommitment(label, who, YEAR, SECRET);
        vm.prank(who);
        registrar.commit(c);
    }

    function _register(address who, string memory label) private returns (bytes32) {
        _commit(who, label);
        vm.warp(block.timestamp + 60);
        vm.prank(who);
        return registrar.register(label, YEAR, SECRET);
    }

    function _eq(string memory a, string memory b) private pure {
        require(keccak256(bytes(a)) == keccak256(bytes(b)), "string mismatch");
    }

    function _reverseAlice() private returns (bytes32 node) {
        node = _register(ALICE, "alice");
        vm.prank(ALICE);
        registrar.setReverse("alice");
    }

    function testReverseOptInAndClear() public {
        _register(ALICE, "alice");
        _eq(registrar.reverseName(ALICE), "");
        vm.prank(ALICE);
        registrar.setReverse("alice");
        _eq(registrar.reverseName(ALICE), "alice.very");
        vm.prank(BOB);
        registrar.clearReverse();
        _eq(registrar.reverseName(ALICE), "alice.very");
        vm.prank(ALICE);
        registrar.clearReverse();
        _eq(registrar.reverseName(ALICE), "");
    }

    function testReverseRejectsImpersonationAndForwardMismatch() public {
        bytes32 node = _register(ALICE, "alice");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.setReverse("alice");
        vm.prank(ALICE);
        registrar.setAddr(node, BOB);
        vm.expectRevert(LiddeRegistrar.InvalidReverse.selector);
        vm.prank(ALICE);
        registrar.setReverse("alice");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.setReverse("alice");
        _eq(registrar.reverseName(BOB), "");
    }

    function testReverseDoesNotReviveAfterAddressChange() public {
        bytes32 node = _reverseAlice();
        vm.prank(ALICE);
        registrar.setAddr(node, BOB);
        _eq(registrar.reverseName(ALICE), "");
        vm.prank(ALICE);
        registrar.setAddr(node, ALICE);
        _eq(registrar.reverseName(ALICE), "");
        vm.prank(ALICE);
        registrar.setReverse("alice");
        _eq(registrar.reverseName(ALICE), "alice.very");
    }

    function testReverseSwitchPrimary() public {
        _reverseAlice();
        _register(ALICE, "second");
        vm.prank(ALICE);
        registrar.setReverse("second");
        _eq(registrar.reverseName(ALICE), "second.very");
    }

    function testReverseAfterTransferAndReturn() public {
        bytes32 node = _reverseAlice();
        vm.prank(ALICE);
        registrar.transfer(node, BOB);
        _eq(registrar.reverseName(ALICE), "");
        vm.prank(BOB);
        registrar.transfer(node, ALICE);
        vm.prank(ALICE);
        registrar.setAddr(node, ALICE);
        _eq(registrar.reverseName(ALICE), "");
    }

    function testReverseExpiryGraceRenewalRequiresOptIn() public {
        bytes32 node = _reverseAlice();
        (, uint256 expiry,) = registrar.leases(node);
        vm.warp(expiry);
        _eq(registrar.reverseName(ALICE), "");
        vm.expectRevert(LiddeRegistrar.LeaseInactive.selector);
        vm.prank(ALICE);
        registrar.setReverse("alice");
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        _eq(registrar.reverseName(ALICE), "");
        vm.prank(ALICE);
        registrar.setReverse("alice");
        _eq(registrar.reverseName(ALICE), "alice.very");
    }

    function testActiveRenewalPreservesReverse() public {
        _reverseAlice();
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        _eq(registrar.reverseName(ALICE), "alice.very");
    }

    function testAdvancedRecordsSetClearAndAuthorization() public {
        bytes32 node = _register(ALICE, "alice");
        vm.prank(ALICE);
        registrar.setText(node, "com.example", "hello");
        vm.prank(ALICE);
        registrar.setContenthash(node, hex"e3010170");
        _eq(registrar.text(node, "com.example"), "hello");
        require(keccak256(registrar.contenthash(node)) == keccak256(hex"e3010170"), "content");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.setText(node, "com.example", "bad");
        vm.expectRevert(LiddeRegistrar.Unauthorized.selector);
        vm.prank(BOB);
        registrar.setContenthash(node, hex"ff");
        vm.prank(ALICE);
        registrar.setText(node, "com.example", "");
        vm.prank(ALICE);
        registrar.setContenthash(node, "");
        _eq(registrar.text(node, "com.example"), "");
        require(registrar.contenthash(node).length == 0, "not cleared");
    }

    function testRecordBounds() public {
        bytes32 node = _register(ALICE, "alice");
        string memory oversized = string(new bytes(1025));
        bytes memory content = new bytes(129);
        vm.expectRevert(LiddeRegistrar.InvalidRecord.selector);
        vm.prank(ALICE);
        registrar.setText(node, "", "value");
        vm.expectRevert(LiddeRegistrar.InvalidRecord.selector);
        vm.prank(ALICE);
        registrar.setText(node, "UPPER", "value");
        vm.expectRevert(LiddeRegistrar.InvalidRecord.selector);
        vm.prank(ALICE);
        registrar.setText(node, "a b", "value");
        vm.expectRevert(LiddeRegistrar.InvalidRecord.selector);
        vm.prank(ALICE);
        registrar.setText(node, "url", oversized);
        vm.expectRevert(LiddeRegistrar.InvalidRecord.selector);
        vm.prank(ALICE);
        registrar.setContenthash(node, content);
    }

    function testRecordEpochOnTransferAndReturn() public {
        bytes32 node = _register(ALICE, "alice");
        vm.prank(ALICE);
        registrar.setText(node, "url", "old");
        vm.prank(ALICE);
        registrar.setContenthash(node, hex"abcd");
        vm.prank(ALICE);
        registrar.transfer(node, BOB);
        _eq(registrar.text(node, "url"), "");
        require(registrar.contenthash(node).length == 0, "stale content");
        vm.prank(BOB);
        registrar.transfer(node, ALICE);
        _eq(registrar.text(node, "url"), "");
        require(registrar.contenthash(node).length == 0, "revived content");
    }

    function testExpiryHidesMetadataAndGraceRenewalRestoresIt() public {
        bytes32 node = _register(ALICE, "alice");
        vm.prank(ALICE);
        registrar.setText(node, "url", "old");
        vm.prank(ALICE);
        registrar.setContenthash(node, hex"abcd");
        (, uint256 expiry,) = registrar.leases(node);
        vm.warp(expiry);
        _eq(registrar.text(node, "url"), "");
        require(registrar.contenthash(node).length == 0, "expired");
        vm.expectRevert(LiddeRegistrar.LeaseInactive.selector);
        vm.prank(ALICE);
        registrar.setText(node, "url", "bad");
        vm.prank(ALICE);
        registrar.renew("alice", YEAR);
        _eq(registrar.text(node, "url"), "old");
    }

    function testReregistrationDoesNotReviveSameOwnersRecords() public {
        bytes32 node = _reverseAlice();
        vm.prank(ALICE);
        registrar.setText(node, "url", "old");
        vm.prank(ALICE);
        registrar.setContenthash(node, hex"abcd");
        (, uint256 expiry,) = registrar.leases(node);
        vm.warp(expiry + 30 days);
        require(_register(ALICE, "alice") == node, "node changed");
        _eq(registrar.reverseName(ALICE), "");
        _eq(registrar.text(node, "url"), "");
        require(registrar.contenthash(node).length == 0, "stale content");
    }

    function testNamespaceRevocationHidesAllRecords() public {
        bytes32 node = _reverseAlice();
        vm.prank(ALICE);
        registrar.setText(node, "url", "old");
        vm.prank(ALICE);
        registrar.setContenthash(node, hex"abcd");
        registry.setSubnodeOwner(bytes32(0), Namehash.labelhash("very"), BOB);
        _eq(registrar.reverseName(ALICE), "");
        _eq(registrar.text(node, "url"), "");
        require(registrar.contenthash(node).length == 0, "revoked");
        vm.expectRevert(LiddeRegistrar.NamespaceInactive.selector);
        registrar.quote("alice", YEAR);
    }

    function testDefaultReservedNamesAndRevealBlocked() public {
        require(!registrar.available("admin") && !registrar.available("support"), "not reserved");
        require(!registrar.available("lidde") && !registrar.available("very"), "not reserved");
        _commit(ALICE, "admin");
        vm.warp(block.timestamp + 60);
        vm.expectRevert(LiddeRegistrar.ReservedName.selector);
        vm.prank(ALICE);
        registrar.register("admin", YEAR, SECRET);
    }

    function testReserveAfterCommitAndUnreserve() public {
        _commit(ALICE, "alice");
        registrar.setReserved("alice", true);
        vm.warp(block.timestamp + 60);
        vm.expectRevert(LiddeRegistrar.ReservedName.selector);
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
        registrar.setReserved("alice", false);
        require(registrar.available("alice"), "not available");
        vm.prank(ALICE);
        registrar.register("alice", YEAR, SECRET);
    }

    function testReservationCannotSeizeActiveOrGraceLease() public {
        bytes32 node = _register(ALICE, "alice");
        vm.expectRevert(LiddeRegistrar.NameUnavailable.selector);
        registrar.setReserved("alice", true);
        (, uint256 expiry,) = registrar.leases(node);
        vm.warp(expiry);
        vm.expectRevert(LiddeRegistrar.NameUnavailable.selector);
        registrar.setReserved("alice", true);
        vm.warp(expiry + 30 days);
        registrar.setReserved("alice", true);
        require(!registrar.available("alice"), "released reserved name");
    }

    function testAdminOnlyAndTwoStepTransfer() public {
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);
        vm.prank(ALICE);
        registrar.setPricing(3, 2, 1);
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);
        vm.prank(ALICE);
        registrar.setReserved("alice", true);
        registrar.proposePolicyAdmin(ALICE);
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);
        vm.prank(BOB);
        registrar.acceptPolicyAdmin();
        registrar.cancelPolicyAdmin();
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);
        vm.prank(ALICE);
        registrar.acceptPolicyAdmin();
        registrar.proposePolicyAdmin(ALICE);
        vm.prank(ALICE);
        registrar.acceptPolicyAdmin();
        require(registrar.policyAdmin() == ALICE && registrar.pendingPolicyAdmin() == address(0), "handover");
        vm.expectRevert(LiddeRegistrar.NotPolicyAdmin.selector);
        registrar.setPricing(3, 2, 1);
        vm.prank(ALICE);
        registrar.setPricing(3, 2, 1);
    }

    function testPricingTiersRoundingAndVersion() public {
        (uint256 amount, uint256 version) = registrar.quote("abc", YEAR);
        require(amount == 5 ether && version == 1, "short rate");
        (amount,) = registrar.quote("abcd", YEAR);
        require(amount == 2 ether, "medium rate");
        (amount,) = registrar.quote("abcde", YEAR);
        require(amount == 1 ether, "standard rate");
        registrar.setPricing(3, 2, 1);
        (amount, version) = registrar.quote("abcde", YEAR + 1);
        require(amount == 2 && version == 2, "round up");
        registrar.setReserved("other", true);
        (, version) = registrar.quote("abcde", YEAR);
        require(version == 3, "policy version");
    }

    function testInvalidPricesAndDuration() public {
        vm.expectRevert(LiddeRegistrar.InvalidPolicy.selector);
        registrar.setPricing(1, 2, 1);
        vm.expectRevert(LiddeRegistrar.InvalidPolicy.selector);
        registrar.setPricing(3, 1, 2);
        uint256 tooHigh = registrar.MAX_ANNUAL_RATE() + 1;
        vm.expectRevert(LiddeRegistrar.InvalidPolicy.selector);
        registrar.setPricing(tooHigh, 1, 1);
        vm.expectRevert(LiddeRegistrar.InvalidDuration.selector);
        registrar.quote("abc", YEAR - 1);
    }

    function testQuotesDoNotEnablePayment() public {
        registrar.setPricing(3 ether, 2 ether, 1 ether);
        bytes32 node = _register(ALICE, "alice");
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(registrar).call{value: 1 wei}(abi.encodeCall(registrar.renew, ("alice", YEAR)));
        require(!ok && address(registrar).balance == 0 && registrar.ownerOf(node) == ALICE, "payment");
    }

    function testFuzzQuoteBounded(uint256 raw, uint256 rawDuration) public {
        uint256 rate = raw % (1e30 + 1);
        uint256 duration = YEAR + rawDuration % (4 * YEAR + 1);
        registrar.setPricing(rate, rate, rate);
        (uint256 amount,) = registrar.quote("alice", duration);
        require(amount == (rate * duration + YEAR - 1) / YEAR, "wrong quote");
        require(amount <= 5 * rate, "overcharge");
    }

    function testFuzzContenthash(bytes calldata raw) public {
        bytes32 node = _register(ALICE, "alice");
        if (raw.length > 128) return;
        vm.prank(ALICE);
        registrar.setContenthash(node, raw);
        require(keccak256(registrar.contenthash(node)) == keccak256(raw), "content");
    }
}
