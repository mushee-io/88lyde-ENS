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

    function _available(bytes32 node) private view returns (bool) {
        Lease storage lease = leases[node];
        return lease.registrant == address(0) || block.timestamp >= lease.expires + GRACE_PERIOD;
    }

    function available(string calldata label) external view returns (bool) {
        bytes32 node = nodeFor(label);
        return namespaceActive() && _available(node);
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

    /// @notice Free local prototype; payment and fee governance intentionally absent.
    function register(string calldata label, uint256 duration, bytes32 secret)
        external onlyActiveNamespace returns (bytes32 node)
    {
        node = nodeFor(label);
        bytes32 commitment = makeCommitment(label, msg.sender, duration, secret);
        Commitment memory entry = commitments[msg.sender][commitment];
        if (!entry.exists) revert MissingCommitment();
        if (block.timestamp < entry.timestamp + MIN_COMMIT_AGE) revert CommitmentTooNew();
        if (block.timestamp >= entry.timestamp + MAX_COMMIT_AGE) revert CommitmentExpired();
        if (!_available(node)) revert NameUnavailable();

        delete commitments[msg.sender][commitment];
        uint256 expires = block.timestamp + duration;
        leases[node] = Lease(msg.sender, expires, msg.sender);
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
        if (block.timestamp >= lease.expires + GRACE_PERIOD) revert LeaseInactive();
        uint256 expires = lease.expires + duration;
        if (expires > block.timestamp + MAX_DURATION) revert InvalidDuration();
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
        leases[node].record = value;
        emit AddrChanged(node, value);
    }

    /// @notice Transfer an active lease without transferring raw registry authority.
    /// @dev Clears the old address to prevent stale identity records.
    function transfer(bytes32 node, address newOwner) external onlyActiveNamespace {
        _requireHolder(node);
        if (newOwner == address(0)) revert ZeroOwner();
        if (newOwner == msg.sender) revert NoChange();
        Lease storage lease = leases[node];
        lease.registrant = newOwner;
        lease.record = address(0);
        emit Transferred(node, msg.sender, newOwner);
        emit AddrChanged(node, address(0));
    }
}
