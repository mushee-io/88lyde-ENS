// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ILiddeRegistry} from "./interfaces/ILiddeRegistry.sol";
import {ILiddeResolver} from "./interfaces/ILiddeResolver.sol";
import {Namehash} from "./libraries/Namehash.sol";

/// @notice Local-only lease registrar and expiry-aware resolver for direct .very names.
/// @dev Registry nodes are held by this contract; lease holders control only the exposed operations.
contract LiddeRegistrar is ILiddeResolver {
    uint256 public constant MIN_COMMIT_AGE = 60 seconds;
    uint256 public constant MAX_COMMIT_AGE = 1 days;
    uint256 public constant MIN_DURATION = 365 days;
    uint256 public constant MAX_DURATION = 5 * 365 days;
    uint256 public constant GRACE_PERIOD = 30 days;

    error InvalidRegistry();
    error NamespaceInactive();
    error AlreadyActivated();
    error InvalidLabel();
    error InvalidDuration();
    error InvalidSecret();
    error InvalidCommitment();
    error CommitmentExists();
    error MissingCommitment();
    error CommitmentTooNew();
    error CommitmentExpired();
    error NameUnavailable();
    error Unauthorized();
    error LeaseInactive();
    error ZeroOwner();
    error NoChange();
    error ReservedName();
    error InvalidPolicy();
    error InvalidRecord();
    error InvalidReverse();
    error NotPolicyAdmin();
    error InvalidRecipient();
    error CommitmentStillLive();
    event CommitmentRemoved(address indexed account, bytes32 indexed commitment);

    uint256 public constant MAX_ANNUAL_RATE = 1e30;
    uint256 public constant MAX_TEXT_BYTES = 1024;
    uint256 public constant MAX_CONTENTHASH_BYTES = 128;

    struct ReverseRecord {
        bytes32 node;
        uint256 version;
    }

    // Illustrative quotes only; no collection or currency conversion.
    struct Pricing {
        uint256 shortAnnual;
        uint256 mediumAnnual;
        uint256 standardAnnual;
    }

    struct Lease {
        address registrant;
        uint256 expires;
        address record;
    }

    struct Commitment {
        uint256 timestamp;
        bool exists;
    }

    ILiddeRegistry public immutable registry;
    bytes32 public immutable root;
    bool public activated;
    uint256 public activationEpoch;
    mapping(bytes32 => Lease) public leases;
    mapping(address => mapping(bytes32 => Commitment)) public commitments;

    address public policyAdmin;
    address public pendingPolicyAdmin;
    uint256 public policyVersion = 1;
    Pricing public pricing;
    mapping(bytes32 => bool) public reserved;
    mapping(bytes32 => uint256) public recordEpoch;
    mapping(bytes32 => uint256) public reverseVersion;
    mapping(bytes32 => string) private labels;
    mapping(address => ReverseRecord) private reverseRecords;
    mapping(bytes32 => mapping(uint256 => mapping(bytes32 => string))) private textRecords;
    mapping(bytes32 => mapping(uint256 => bytes)) private contentRecords;

    event PolicyAdminProposed(address indexed nominee);
    event PolicyAdminChanged(address indexed previousAdmin, address indexed newAdmin);
    event ReservedChanged(bytes32 indexed node, bool reserved, uint256 version);
    event PricingChanged(uint256 shortAnnual, uint256 mediumAnnual, uint256 standardAnnual, uint256 version);
    event ReverseChanged(address indexed account, bytes32 indexed node, uint256 version);
    event TextChanged(bytes32 indexed node, uint256 indexed epoch, string key, string value);
    event ContenthashChanged(bytes32 indexed node, uint256 indexed epoch, bytes value);

    event Activated(bytes32 indexed root, uint256 epoch);
    event Committed(address indexed account, bytes32 indexed commitment, uint256 timestamp);
    event Registered(bytes32 indexed node, string label, address indexed registrant, uint256 expires);
    event Renewed(bytes32 indexed node, address indexed registrant, uint256 expires);
    event Transferred(bytes32 indexed node, address indexed previousOwner, address indexed newOwner);
    event AddrChanged(bytes32 indexed node, address value);

    constructor(ILiddeRegistry registry_) {
        if (address(registry_).code.length == 0) revert InvalidRegistry();
        registry = registry_;
        root = Namehash.veryRoot();
        policyAdmin = registry_.owner(bytes32(0));
        if (policyAdmin == address(0)) revert InvalidPolicy();
        // Provisional quote units (native smallest denomination per 365 days).
        pricing = Pricing(5 ether, 2 ether, 1 ether);
        reserved[Namehash.child(root, Namehash.labelhash("admin"))] = true;
        reserved[Namehash.child(root, Namehash.labelhash("support"))] = true;
        reserved[Namehash.child(root, Namehash.labelhash("lidde"))] = true;
        reserved[Namehash.child(root, Namehash.labelhash("very"))] = true;
    }

    /// @notice One-time activation after root governance delegates .very to this contract.
    /// @dev Permissionless because only registry authority can perform delegation.
    function activate() external {
        if (activated) revert AlreadyActivated();
        if (registry.owner(root) != address(this)) revert NamespaceInactive();
        activationEpoch = registry.epoch(root);
        activated = true;
        emit Activated(root, activationEpoch);
    }

    function namespaceActive() public view returns (bool) {
        return activated && registry.owner(root) == address(this) && registry.epoch(root) == activationEpoch;
    }

    modifier onlyActiveNamespace() {
        if (!namespaceActive()) revert NamespaceInactive();
        _;
    }

    modifier onlyPolicyAdmin() {
        if (msg.sender != policyAdmin) revert NotPolicyAdmin();
        _;
    }

    function proposePolicyAdmin(address nominee) external onlyPolicyAdmin onlyActiveNamespace {
        if (nominee == address(0) || nominee == policyAdmin || nominee == address(this) || nominee == address(registry)) revert InvalidPolicy();
        pendingPolicyAdmin = nominee;
        emit PolicyAdminProposed(nominee);
    }

    function cancelPolicyAdmin() external onlyPolicyAdmin onlyActiveNamespace {
        pendingPolicyAdmin = address(0);
        emit PolicyAdminProposed(address(0));
    }

    function acceptPolicyAdmin() external onlyActiveNamespace {
        if (msg.sender != pendingPolicyAdmin) revert NotPolicyAdmin();
        address previous = policyAdmin;
        policyAdmin = msg.sender;
        pendingPolicyAdmin = address(0);
        emit PolicyAdminChanged(previous, msg.sender);
    }

    function setReserved(string calldata label, bool value) external onlyPolicyAdmin onlyActiveNamespace {
        bytes32 node = nodeFor(label);
        if (reserved[node] == value) revert NoChange();
        // Existing leases, including grace-period leases, cannot be reserved.
        if (value && !_leaseAvailable(node)) revert NameUnavailable();
        reserved[node] = value;
        emit ReservedChanged(node, value, ++policyVersion);
    }

    function setPricing(uint256 shortAnnual, uint256 mediumAnnual, uint256 standardAnnual)
        external onlyPolicyAdmin onlyActiveNamespace
    {
        if (shortAnnual > MAX_ANNUAL_RATE || shortAnnual < mediumAnnual || mediumAnnual < standardAnnual) {
            revert InvalidPolicy();
        }
        pricing = Pricing(shortAnnual, mediumAnnual, standardAnnual);
        emit PricingChanged(shortAnnual, mediumAnnual, standardAnnual, ++policyVersion);
    }

    /// @notice Informational quote only; not a charge or a promise of future price.
    /// @dev Same rate for registration and renewal. Round up to the next smallest unit.
    function quote(string calldata label, uint256 duration)
        external view onlyActiveNamespace returns (uint256 amount, uint256 version)
    {
        nodeFor(label);
        _checkDuration(duration);
        uint256 length = bytes(label).length;
        uint256 annual = length == 3 ? pricing.shortAnnual
            : length == 4 ? pricing.mediumAnnual : pricing.standardAnnual;
        amount = (annual * duration + MIN_DURATION - 1) / MIN_DURATION;
        version = policyVersion;
    }

    /// @notice Accept only canonical lowercase ASCII labels (3-63 bytes).
    function validLabel(string memory label) public pure returns (bool) {
        bytes memory s = bytes(label);
        if (s.length < 3 || s.length > 63 || s[0] == 0x2d || s[s.length - 1] == 0x2d) return false;
        for (uint256 i; i < s.length; ++i) {
            bytes1 c = s[i];
            if (!((c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39) || c == 0x2d)) return false;
        }
        return true;
    }

    function nodeFor(string memory label) public view returns (bytes32) {
        if (!validLabel(label)) revert InvalidLabel();
        return Namehash.child(root, Namehash.labelhash(label));
    }

    function _leaseAvailable(bytes32 node) private view returns (bool) {
        Lease storage lease = leases[node];
        return lease.registrant == address(0) || block.timestamp >= lease.expires + GRACE_PERIOD;
    }

    function available(string calldata label) external view returns (bool) {
        bytes32 node = nodeFor(label);
        return namespaceActive() && !reserved[node] && _leaseAvailable(node);
    }

    function _checkDuration(uint256 duration) private pure {
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert InvalidDuration();
    }

    /// @dev Includes sender, registrar and chain to prevent copied reveals and cross-domain replay.
    function makeCommitment(string memory label, address account, uint256 duration, bytes32 secret)
        public view returns (bytes32)
    {
        _checkDuration(duration);
        if (secret == bytes32(0)) revert InvalidSecret();
        return keccak256(abi.encode(block.chainid, address(this), nodeFor(label), account, duration, secret));
    }

    function commit(bytes32 commitment) external onlyActiveNamespace {
        if (commitment == bytes32(0)) revert InvalidCommitment();
        Commitment storage previous = commitments[msg.sender][commitment];
        if (previous.exists && block.timestamp < previous.timestamp + MAX_COMMIT_AGE) revert CommitmentExists();
        commitments[msg.sender][commitment] = Commitment(block.timestamp, true);
        emit Committed(msg.sender, commitment, block.timestamp);
    }

    /// @notice A committer can discard its own commitment, even if the namespace is inactive.
    function cancelCommitment(bytes32 commitment) external {
        if (!commitments[msg.sender][commitment].exists) revert MissingCommitment();
        delete commitments[msg.sender][commitment];
        emit CommitmentRemoved(msg.sender, commitment);
    }

    /// @notice Anyone can remove an expired commitment; live commitments cannot be deleted by others.
    function pruneExpiredCommitment(address account, bytes32 commitment) external {
        Commitment memory entry = commitments[account][commitment];
        if (!entry.exists) revert MissingCommitment();
        if (block.timestamp < entry.timestamp + MAX_COMMIT_AGE) revert CommitmentStillLive();
        delete commitments[account][commitment];
        emit CommitmentRemoved(account, commitment);
    }

    /// @notice Free local prototype; informational pricing is never collected.
    function register(string calldata label, uint256 duration, bytes32 secret)
        external onlyActiveNamespace returns (bytes32 node)
    {
        node = nodeFor(label);
        bytes32 commitment = makeCommitment(label, msg.sender, duration, secret);
        Commitment memory entry = commitments[msg.sender][commitment];
        if (!entry.exists) revert MissingCommitment();
        if (block.timestamp < entry.timestamp + MIN_COMMIT_AGE) revert CommitmentTooNew();
        if (block.timestamp >= entry.timestamp + MAX_COMMIT_AGE) revert CommitmentExpired();
        if (reserved[node]) revert ReservedName();
        if (!_leaseAvailable(node)) revert NameUnavailable();

        delete commitments[msg.sender][commitment];
        uint256 expires = block.timestamp + duration;
        leases[node] = Lease(msg.sender, expires, msg.sender);
        labels[node] = label;
        ++recordEpoch[node];
        ++reverseVersion[node];
        registry.setSubnodeOwner(root, Namehash.labelhash(label), address(this));
        registry.setResolver(node, address(this));
        emit Registered(node, label, msg.sender, expires);
        emit AddrChanged(node, msg.sender);
    }

    /// @notice Active or grace-period holder may extend from the previous expiry.
    function renew(string calldata label, uint256 duration) external onlyActiveNamespace {
        _checkDuration(duration);
        bytes32 node = nodeFor(label);
        Lease storage lease = leases[node];
        if (lease.registrant != msg.sender) revert Unauthorized();
        if (block.timestamp >= lease.expires + GRACE_PERIOD || registry.owner(node) != address(this) || registry.resolver(node) != address(this)) revert LeaseInactive();
        uint256 expires = lease.expires + duration;
        if (expires > block.timestamp + MAX_DURATION) revert InvalidDuration();
        if (block.timestamp >= lease.expires) ++reverseVersion[node];
        lease.expires = expires;
        emit Renewed(node, msg.sender, expires);
    }

    function _live(bytes32 node) private view returns (bool) {
        Lease storage lease = leases[node];
        return namespaceActive() && lease.registrant != address(0) && block.timestamp < lease.expires
            && registry.owner(node) == address(this) && registry.resolver(node) == address(this);
    }

    /// @notice Effective lease owner, not the underlying registry custodian.
    function ownerOf(bytes32 node) external view returns (address) {
        return _live(node) ? leases[node].registrant : address(0);
    }

    function addr(bytes32 node) external view override returns (address) {
        return _live(node) ? leases[node].record : address(0);
    }

    function _requireHolder(bytes32 node) private view {
        if (!_live(node)) revert LeaseInactive();
        if (leases[node].registrant != msg.sender) revert Unauthorized();
    }

    function setAddr(bytes32 node, address value) external override onlyActiveNamespace {
        _requireHolder(node);
        if (leases[node].record != value) ++reverseVersion[node];
        leases[node].record = value;
        emit AddrChanged(node, value);
    }

    /// @notice Set one's own primary name. Both the live lease and its forward record must match.
    function setReverse(string calldata label) external onlyActiveNamespace {
        bytes32 node = nodeFor(label);
        _requireHolder(node);
        if (leases[node].record != msg.sender) revert InvalidReverse();
        uint256 version = reverseVersion[node];
        reverseRecords[msg.sender] = ReverseRecord(node, version);
        emit ReverseChanged(msg.sender, node, version);
    }

    function clearReverse() external {
        delete reverseRecords[msg.sender];
        emit ReverseChanged(msg.sender, bytes32(0), 0);
    }

    /// @notice Returns an empty string when there is no verified, live primary name.
    function reverseName(address account) external view returns (string memory) {
        ReverseRecord memory entry = reverseRecords[account];
        if (account == address(0) || !_live(entry.node) || entry.version != reverseVersion[entry.node]
            || leases[entry.node].registrant != account || leases[entry.node].record != account) {
            return "";
        }
        return string.concat(labels[entry.node], ".very");
    }

    function _validKey(string memory key) private pure returns (bool) {
        bytes memory k = bytes(key);
        if (k.length == 0 || k.length > 64) return false;
        for (uint256 i; i < k.length; ++i) {
            bytes1 c = k[i];
            if (!((c >= 0x61 && c <= 0x7a) || (c >= 0x30 && c <= 0x39)
                || c == 0x2e || c == 0x2d || c == 0x5f)) return false;
        }
        return true;
    }

    /// @notice Arbitrary bounded text metadata; values are untrusted and public.
    function setText(bytes32 node, string calldata key, string calldata value) external onlyActiveNamespace {
        _requireHolder(node);
        if (!_validKey(key) || bytes(value).length > MAX_TEXT_BYTES) revert InvalidRecord();
        uint256 epoch = recordEpoch[node];
        textRecords[node][epoch][keccak256(bytes(key))] = value;
        emit TextChanged(node, epoch, key, value);
    }

    function text(bytes32 node, string calldata key) external view returns (string memory) {
        if (!_validKey(key)) revert InvalidRecord();
        if (!_live(node)) return "";
        return textRecords[node][recordEpoch[node]][keccak256(bytes(key))];
    }

    /// @notice Bounded opaque contenthash bytes; codec validation is a future client responsibility.
    function setContenthash(bytes32 node, bytes calldata value) external onlyActiveNamespace {
        _requireHolder(node);
        if (value.length > MAX_CONTENTHASH_BYTES) revert InvalidRecord();
        uint256 epoch = recordEpoch[node];
        contentRecords[node][epoch] = value;
        emit ContenthashChanged(node, epoch, value);
    }

    function contenthash(bytes32 node) external view returns (bytes memory) {
        if (!_live(node)) return "";
        return contentRecords[node][recordEpoch[node]];
    }

    /// @notice Transfer an active lease without transferring raw registry authority.
    /// @dev Clears the old address to prevent stale identity records.
    function transfer(bytes32 node, address newOwner) external onlyActiveNamespace {
        _requireHolder(node);
        if (newOwner == address(0)) revert ZeroOwner();
        if (newOwner == msg.sender) revert NoChange();
        if (newOwner == address(this) || newOwner == address(registry)) revert InvalidRecipient();
        Lease storage lease = leases[node];
        lease.registrant = newOwner;
        lease.record = address(0);
        ++recordEpoch[node];
        ++reverseVersion[node];
        emit Transferred(node, msg.sender, newOwner);
        emit AddrChanged(node, address(0));
    }
}
