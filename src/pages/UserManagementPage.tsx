import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Users,
  Plus,
  Search,
  Shield,
  Lock,
  Mail,
  User as UserIcon,
  X,
  AlertOctagon,
  RefreshCw,
  CheckCircle,
  Trash2,
  Key,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Square,
  AlertTriangle,
  Layers,
  UserMinus,
  Pencil,
  UserX,
} from "lucide-react";
import axios from "axios";
import { useToast } from "../components/Toast";
import LoadingSpinner from "../components/LoadingSpinner";
import StatusBadge from "../components/StatusBadge";
import { useRole } from "../context/RoleContext";
import { getUsers, createUser, updateUser, disableUser, type User } from "../api/usersApi";
import {
  getDataDeletionRequests,
  approveDataDeletionRequest,
  rejectDataDeletionRequest,
  type DataDeletionRequest,
} from "../api/dataDeletionApi";
import {
  getRolesList,
  createRole,
  deleteRole,
  getPermissionsList,
  updateRolePermissions,
  type Role,
  type PermissionGroup,
} from "../api/rolesApi";
import { getApiErrorMessage } from "../utils/apiUtils";
import { tr, locale } from "../i18n/tr";

type ActiveTab = "users" | "roles" | "deletion-requests";

export const UserManagementPage: React.FC = () => {
  const { showSuccess, showError } = useToast();
  const { currentRole, hasPermission } = useRole();
  // P3-8 / 2c-A-03: the deletion-requests endpoints require customers.approve on the server, not users.create.
  const canApproveDeletions = hasPermission("customers.approve");

  const [activeTab, setActiveTab] = useState<ActiveTab>("users");

  // Main Data States
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<boolean>(false);

  // Search State
  const [userSearchQuery, setUserSearchQuery] = useState<string>("");
  const [roleSearchQuery, setRoleSearchQuery] = useState<string>("");

  // Modals States - User Creation
  const [isUserModalOpen, setIsUserModalOpen] = useState<boolean>(false);
  const [userFormData, setUserFormData] = useState({
    name: "",
    password: "",
    roleId: "",
  });
  const [isSubmittingUser, setIsSubmittingUser] = useState<boolean>(false);

  // Modals States - User Editing
  const [isEditUserModalOpen, setIsEditUserModalOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: "",
    roleId: "",
    isActive: true,
  });
  const [isSubmittingEditUser, setIsSubmittingEditUser] = useState<boolean>(false);

  // Disable User Confirmation Modal State
  const [userToDisable, setUserToDisable] = useState<User | null>(null);
  const [isDisablingUser, setIsDisablingUser] = useState<boolean>(false);

  // Modals States - Roles & Permissions
  const [isRoleModalOpen, setIsRoleModalOpen] = useState<boolean>(false);
  const [roleFormData, setRoleFormData] = useState({ name: "", description: "" });
  const [isSubmittingRole, setIsSubmittingRole] = useState<boolean>(false);

  // Delete Role State
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);
  const [isDeletingRole, setIsDeletingRole] = useState<boolean>(false);

  // Permissions Modal State
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState<boolean>(false);
  const [selectedRoleForPermissions, setSelectedRoleForPermissions] = useState<Role | null>(null);
  const [permissionGroups, setPermissionGroups] = useState<PermissionGroup[]>([]);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState<boolean>(false);
  const [isSavingPermissions, setIsSavingPermissions] = useState<boolean>(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  // Data Deletion Requests State
  const [deletionRequests, setDeletionRequests] = useState<DataDeletionRequest[]>([]);
  const [deletionStatusFilter, setDeletionStatusFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [deletionPage, setDeletionPage] = useState<number>(1);
  const [deletionTotalPages, setDeletionTotalPages] = useState<number>(1);
  const [deletionTotalCount, setDeletionTotalCount] = useState<number>(0);
  const [loadingDeletionRequests, setLoadingDeletionRequests] = useState<boolean>(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);

  // Deletion Request Modals
  const [requestToApprove, setRequestToApprove] = useState<DataDeletionRequest | null>(null);
  const [isApproveCheckboxChecked, setIsApproveCheckboxChecked] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);

  const [requestToReject, setRequestToReject] = useState<DataDeletionRequest | null>(null);
  const [rejectAdminNotes, setRejectAdminNotes] = useState<string>("");
  const [isRejecting, setIsRejecting] = useState<boolean>(false);

  // Helper getters
  const getRoleId = (roleObj?: Role): string => roleObj?.id || roleObj?.name || "";

  const getRoleLabel = (roleObj?: Role): string =>
    roleObj?.description || roleObj?.label || roleObj?.name || getRoleId(roleObj) || tr("auto.65c7aee2");

  // Calculate actual user count per role
  const getUserCountForRole = (role: Role): number => {
    if (typeof role.userCount === "number" && role.userCount > 0) {
      return role.userCount;
    }
    const rId = (role.id || "").toLowerCase();
    const rName = (role.name || "").toLowerCase();
    return users.filter((u) => {
      let uRole: string;
      if (typeof u?.role === "object" && u?.role !== null) {
        uRole = ((u.role as Role).id || (u.role as Role).name || "").toLowerCase();
      } else {
        uRole = (u?.role || u?.roleId || "").toLowerCase();
      }
      return (rId && uRole === rId) || (rName && uRole === rName);
    }).length;
  };

  // Safe user role label getter
  const getUserRoleDisplayName = (user: User, safeRolesList: Role[]): string => {
    if (typeof user?.role === "object" && user?.role !== null) {
      const rObj = user.role as Role;
      if (rObj.description) return rObj.description;
      if (rObj.label) return rObj.label;
      if (rObj.name) {
        const match = safeRolesList.find((r) => r.name === rObj.name || r.id === rObj.name);
        return match ? getRoleLabel(match) : rObj.name;
      }
      if (rObj.id) {
        const match = safeRolesList.find((r) => r.id === rObj.id || r.name === rObj.id);
        return match ? getRoleLabel(match) : rObj.id;
      }
    }

    const roleKey = typeof user?.role === "string" ? user.role : user?.roleId || "";
    if (roleKey) {
      const match = safeRolesList.find((r) => r.id === roleKey || r.name === roleKey || r.description === roleKey);
      if (match) return getRoleLabel(match);
      return roleKey;
    }

    return "—";
  };

  // The server profile may arrive after the first render: read the role through a ref so a late profile
  // adds the roles (effect below) instead of reloading the users (P4-NEW-7).
  const isFullAdminRef = useRef(currentRole === "full_admin");
  useEffect(() => {
    isFullAdminRef.current = currentRole === "full_admin";
  }, [currentRole]);
  const rolesRequestedRef = useRef(false);
  // Load Users & Roles
  const fetchUsersAndRoles = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAccessDenied(false);

    try {
      // The roles list is for the full admin only (the endpoint answers 403 to anyone else) (P4-NEW-7)
      rolesRequestedRef.current = isFullAdminRef.current;
      const [usersData, rolesData] = await Promise.all([
        getUsers(),
        isFullAdminRef.current ? getRolesList() : Promise.resolve([]),
      ]);

      const safeUsersList = Array.isArray(usersData) ? usersData : [];
      const safeRolesList = Array.isArray(rolesData) ? rolesData : [];

      setUsers(safeUsersList);
      setRoles(safeRolesList);
    } catch (err: unknown) {
      if (axios.isAxiosError(err) && err.response?.status === 403) {
        setAccessDenied(true);
        setError(tr("auto.7650c0e3"));
      } else {
        const apiMsg = getApiErrorMessage(err, tr("auto.8543be19"));
        setError(apiMsg);
        showError(apiMsg);
      }
    } finally {
      setLoading(false);
    }
  }, [showError]);

  const fetchDeletionRequests = useCallback(async () => {
    if (!canApproveDeletions) return;
    setLoadingDeletionRequests(true);
    setDeletionError(null);
    try {
      const res = await getDataDeletionRequests({
        page: deletionPage,
        limit: 10,
        status: deletionStatusFilter !== "ALL" ? deletionStatusFilter : undefined,
      });
      setDeletionRequests(res?.requests || []);
      setDeletionTotalCount(res?.total || 0);
      setDeletionTotalPages(res?.totalPages || 1);
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.1c8f2732"));
      setDeletionError(apiMsg);
    } finally {
      setLoadingDeletionRequests(false);
    }
  }, [canApproveDeletions, deletionPage, deletionStatusFilter]);

  useEffect(() => {
    fetchUsersAndRoles();
  }, [fetchUsersAndRoles]);

  // A profile that arrives after the first load: add the roles without reloading the users.
  useEffect(() => {
    if (currentRole !== "full_admin" || rolesRequestedRef.current) return;
    rolesRequestedRef.current = true;
    getRolesList()
      .then((list) => {
        if (Array.isArray(list)) setRoles(list);
      })
      .catch(() => undefined);
  }, [currentRole]);

  useEffect(() => {
    if (activeTab === "deletion-requests" && canApproveDeletions) {
      fetchDeletionRequests();
    }
  }, [activeTab, canApproveDeletions, fetchDeletionRequests]);

  const safeUsers = Array.isArray(users) ? users : [];
  const safeRoles = Array.isArray(roles) ? roles : [];

  // The roles can arrive after the add-user form was opened (the profile that says "full admin" is loaded after the users).
  // The select shows the first role until one is chosen, so the value used for the select AND for the request is derived at render
  // time (no effect: an effect could run after a fast click and send no role).
  const firstRoleId = safeRoles[0]?.id || safeRoles[0]?.name || "";
  const newUserRoleId = userFormData.roleId || firstRoleId;

  // User Actions
  const handleOpenAddUserModal = () => {
    const initialRoleId = safeRoles[0]?.id || safeRoles[0]?.name || "";
    setUserFormData({
      name: "",
      password: "",
      roleId: initialRoleId,
    });
    setIsUserModalOpen(true);
  };

  const handleUserFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!userFormData.name.trim() || !userFormData.password.trim()) {
      showError(tr("auto.95dd947d"));
      return;
    }

    setIsSubmittingUser(true);

    try {
      await createUser({
        name: userFormData.name.trim(),
        username: userFormData.name.trim(),
        password: userFormData.password,
        roleId: newUserRoleId.trim() || undefined,
      });
      showSuccess(tr("auto.8cbedbe6"));
      setIsUserModalOpen(false);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.579c6308"));
      showError(apiMsg);
    } finally {
      setIsSubmittingUser(false);
    }
  };

  const handleOpenEditUserModal = (userToEdit: User) => {
    setEditingUser(userToEdit);

    let currentRoleId = "";
    if (userToEdit.roleId) {
      currentRoleId = userToEdit.roleId;
    } else if (typeof userToEdit.role === "object" && userToEdit.role !== null) {
      currentRoleId = (userToEdit.role as Role).id || (userToEdit.role as Role).name || "";
    } else if (typeof userToEdit.role === "string") {
      currentRoleId = userToEdit.role;
    }

    if (!currentRoleId && safeRoles.length > 0) {
      currentRoleId = safeRoles[0].id || "";
    }

    setEditFormData({
      name: userToEdit.fullName || userToEdit.name || "",
      roleId: currentRoleId,
      isActive: !userToEdit.disabled,
    });
    setIsEditUserModalOpen(true);
  };

  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!editingUser?.id) return;
    if (!editFormData.name.trim()) {
      showError(tr("auto.96582935"));
      return;
    }

    setIsSubmittingEditUser(true);

    try {
      await updateUser(editingUser.id, {
        name: editFormData.name.trim(),
        roleId: editFormData.roleId.trim() || undefined,
        isActive: editFormData.isActive,
      });
      showSuccess(tr("auto.2b03de3f"));
      setIsEditUserModalOpen(false);
      setEditingUser(null);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.9caf47cf"));
      showError(apiMsg);
    } finally {
      setIsSubmittingEditUser(false);
    }
  };

  const handleOpenDisableUserModal = (u: User) => {
    setUserToDisable(u);
  };

  const handleDisableUserConfirm = async () => {
    if (!userToDisable?.id) return;

    setIsDisablingUser(true);
    try {
      await disableUser(userToDisable.id);
      showSuccess(tr("auto.91e81f20", { v0: userToDisable.fullName || userToDisable.name }));
      setUserToDisable(null);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.97c17770"));
      showError(apiMsg);
    } finally {
      setIsDisablingUser(false);
    }
  };

  // Role Actions
  const handleOpenAddRoleModal = () => {
    setRoleFormData({ name: "", description: "" });
    setIsRoleModalOpen(true);
  };

  const handleRoleNameChange = (rawName: string) => {
    const sanitized = rawName.toLowerCase().replace(/[^a-z0-9_]/g, "_");
    setRoleFormData((prev) => ({ ...prev, name: sanitized }));
  };

  const handleRoleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!roleFormData.name.trim() || !roleFormData.description.trim()) {
      showError(tr("auto.9a1b7c04"));
      return;
    }

    setIsSubmittingRole(true);

    try {
      await createRole({
        name: roleFormData.name,
        description: roleFormData.description,
        permissionIds: [],
      });
      showSuccess(tr("auto.0ef589e2"));
      setIsRoleModalOpen(false);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.77625e24"));
      showError(apiMsg);
    } finally {
      setIsSubmittingRole(false);
    }
  };

  const handleDeleteRoleConfirm = async () => {
    if (!roleToDelete) return;

    setIsDeletingRole(true);
    try {
      await deleteRole(roleToDelete.id);
      showSuccess(tr("auto.2344c666", { v0: getRoleLabel(roleToDelete) }));
      setRoleToDelete(null);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.6b78a3b9", { v0: getRoleLabel(roleToDelete) }));
      showError(apiMsg);
    } finally {
      setIsDeletingRole(false);
    }
  };

  // Permissions Modal Logic
  const handleOpenPermissionsModal = async (role: Role) => {
    if (role.isProtected || role.name === "full_admin" || role.id === "full_admin") {
      showError(tr("auto.2aa21ee1"));
      return;
    }

    setSelectedRoleForPermissions(role);
    setIsPermissionsModalOpen(true);
    setLoadingPermissions(true);

    try {
      const groups = await getPermissionsList();
      setPermissionGroups(groups);

      const rolePerms = role.permissions || [];
      const extractedIds: string[] = rolePerms
        .map((p) => {
          if (typeof p === "string") return p;
          return p?.id || p?.key || "";
        })
        .filter(Boolean);
      setSelectedPermissionIds(extractedIds);
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.691c014c"));
      showError(apiMsg);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const togglePermissionSelect = (permIdOrKey: string) => {
    setSelectedPermissionIds((prev) =>
      prev.includes(permIdOrKey) ? prev.filter((id) => id !== permIdOrKey) : [...prev, permIdOrKey],
    );
  };

  const toggleSectionSelectAll = (group: PermissionGroup) => {
    const groupPermIds = group.permissions.map((p) => p.id || p.key).filter(Boolean) as string[];
    const allSelected = groupPermIds.every((id) => selectedPermissionIds.includes(id));

    if (allSelected) {
      setSelectedPermissionIds((prev) => prev.filter((id) => !groupPermIds.includes(id)));
    } else {
      setSelectedPermissionIds((prev) => Array.from(new Set([...prev, ...groupPermIds])));
    }
  };

  const toggleSectionCollapse = (department: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [department]: !prev[department],
    }));
  };

  const handleSaveRolePermissions = async () => {
    if (!selectedRoleForPermissions) return;

    setIsSavingPermissions(true);
    try {
      await updateRolePermissions(selectedRoleForPermissions.id, selectedPermissionIds);
      showSuccess(tr("auto.c945c88f", { v0: getRoleLabel(selectedRoleForPermissions) }));
      setIsPermissionsModalOpen(false);
      fetchUsersAndRoles();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.4e90a86c"));
      showError(apiMsg);
    } finally {
      setIsSavingPermissions(false);
    }
  };

  const handleApproveDeletion = async () => {
    if (!requestToApprove) return;
    setIsApproving(true);
    try {
      await approveDataDeletionRequest(requestToApprove.id);
      showSuccess(tr("auto.2dd461d1"));
      setRequestToApprove(null);
      setIsApproveCheckboxChecked(false);
      fetchDeletionRequests();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.b64dfaf4"));
      showError(apiMsg);
      setRequestToApprove(null);
      setIsApproveCheckboxChecked(false);
      fetchDeletionRequests();
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectDeletion = async () => {
    if (!requestToReject) return;
    setIsRejecting(true);
    try {
      await rejectDataDeletionRequest(requestToReject.id, rejectAdminNotes.trim() || undefined);
      showSuccess(tr("auto.99ee65f7"));
      setRequestToReject(null);
      setRejectAdminNotes("");
      fetchDeletionRequests();
    } catch (err: unknown) {
      const apiMsg = getApiErrorMessage(err, tr("auto.c69bbc63"));
      showError(apiMsg);
      setRequestToReject(null);
      setRejectAdminNotes("");
      fetchDeletionRequests();
    } finally {
      setIsRejecting(false);
    }
  };

  // Filtering
  const filteredUsers = safeUsers.filter((user) => {
    if (!user) return false;
    const query = userSearchQuery.toLowerCase().trim();
    const nameStr = (user?.fullName || user?.name || "").toLowerCase();
    const emailStr = `${user?.email || ""} ${user?.username || ""}`.toLowerCase();
    const roleStr = getUserRoleDisplayName(user, safeRoles).toLowerCase();

    return nameStr.includes(query) || emailStr.includes(query) || roleStr.includes(query);
  });

  const filteredRoles = safeRoles.filter((role) => {
    if (!role) return false;
    const query = roleSearchQuery.toLowerCase().trim();
    const nameStr = (role?.name || "").toLowerCase();
    const labelStr = (role?.label || role?.description || "").toLowerCase();
    return nameStr.includes(query) || labelStr.includes(query);
  });

  if (accessDenied) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center text-center p-8 bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="w-16 h-16 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center">
          <AlertOctagon className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-heading text-charcoal dark:text-white">{tr("auto.ec854b2d")}</h2>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-2 max-w-md">
            {tr("auto.a80a7d95")}
            <code className="font-mono bg-ivory dark:bg-slate-800 px-1.5 py-0.5 rounded text-charcoal dark:text-slate-200">
              users.view
            </code>
            ).
          </p>
        </div>
        <button onClick={fetchUsersAndRoles} className="btn-secondary text-xs flex items-center gap-2 mt-4">
          <RefreshCw className="w-4 h-4" />
          <span>{tr("auto.2e47b5f2")}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="font-heading text-2xl font-bold text-charcoal dark:text-white flex items-center gap-2.5">
            <Users className="w-7 h-7 text-charcoal dark:text-gold" />
            {tr("auto.97e21d01")}
          </h1>
          <p className="text-xs text-warm-gray dark:text-slate-400 mt-1">{tr("auto.f736b7a1")}</p>
        </div>

        {activeTab === "users" && hasPermission("users.create") && (
          <button
            onClick={handleOpenAddUserModal}
            className="btn-primary text-xs flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.260caacc")}</span>
          </button>
        )}
        {activeTab === "roles" && (
          <button
            onClick={handleOpenAddRoleModal}
            className="btn-primary text-xs flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("auto.361b2c2d")}</span>
          </button>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab("users")}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-colors border-b-2 -mb-px whitespace-nowrap ${
            activeTab === "users"
              ? "border-charcoal dark:border-gold text-charcoal dark:text-gold"
              : "border-transparent text-warm-gray hover:text-charcoal dark:hover:text-white"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            {tr("auto.1cfccc40")}
            {safeUsers.length})
          </span>
        </button>

        <button
          onClick={() => setActiveTab("roles")}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-colors border-b-2 -mb-px whitespace-nowrap ${
            activeTab === "roles"
              ? "border-charcoal dark:border-gold text-charcoal dark:text-gold"
              : "border-transparent text-warm-gray hover:text-charcoal dark:hover:text-white"
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>
            {tr("auto.bc11f4fa")}
            {safeRoles.length})
          </span>
        </button>

        {canApproveDeletions && (
          <button
            onClick={() => setActiveTab("deletion-requests")}
            className={`flex items-center gap-2 px-5 py-3 text-xs font-bold transition-colors border-b-2 -mb-px whitespace-nowrap ${
              activeTab === "deletion-requests"
                ? "border-charcoal dark:border-gold text-charcoal dark:text-gold"
                : "border-transparent text-warm-gray hover:text-charcoal dark:hover:text-white"
            }`}
          >
            <UserMinus className="w-4 h-4 text-burgundy" />
            <span>
              {tr("auto.f1d59792")}
              {deletionTotalCount})
            </span>
          </button>
        )}
      </div>

      {/* Error Alert */}
      {error && !accessDenied && (
        <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button
            onClick={fetchUsersAndRoles}
            className="underline font-bold hover:text-red-900 dark:hover:text-red-100"
          >
            {tr("auto.0c93c701")}
          </button>
        </div>
      )}

      {/* TAB 1: USERS LIST */}
      {activeTab === "users" && (
        <>
          {/* Search Bar */}
          <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-4">
            <div className="relative">
              <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                placeholder={tr("auto.d5da68d6")}
                className="w-full pr-10 pl-4 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
              />
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-surface dark:bg-slate-900 rounded-3xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3">
                <LoadingSpinner />
                <p className="text-xs text-warm-gray">{tr("auto.c41009cd")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto" tabIndex={0}>
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                      <th className="py-3.5 px-4">{tr("auto.d79fe04a")}</th>
                      <th className="py-3.5 px-4">{tr("auto.0915ef8e")}</th>
                      <th className="py-3.5 px-4">{tr("auto.22b7cdbc")}</th>
                      <th className="py-3.5 px-4 text-center">{tr("auto.d6370401")}</th>
                      <th className="py-3.5 px-4 text-center">{tr("auto.070d26e1")}</th>
                      <th className="py-3.5 px-4 text-center">{tr("auto.732b0b6a")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-warm-gray">
                          {tr("auto.eda4c6cd")}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((user, idx) => {
                        if (!user) return null;
                        const isDisabled = Boolean(
                          user?.disabled ||
                          user?.isBlocked ||
                          user?.status === "disabled" ||
                          user?.status === "INACTIVE",
                        );
                        const userName = user?.fullName || user?.name || tr("auto.068a0583");
                        const userEmail =
                          user?.username || (user?.email?.endsWith("@staff.rive.invalid") ? "—" : user?.email) || "—";
                        const userRoleDisplay = getUserRoleDisplayName(user, safeRoles);

                        return (
                          <tr
                            key={user?.id || `user-row-${idx}`}
                            className="hover:bg-ivory/60 dark:hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-charcoal dark:text-gold shrink-0">
                                  {userName.charAt(0).toUpperCase()}
                                </div>
                                <span>{userName}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-warm-gray font-mono dir-ltr text-right">{userEmail}</td>
                            <td className="py-3.5 px-4">
                              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                                {userRoleDisplay}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <StatusBadge
                                status={isDisabled ? "cancelled" : "delivered"}
                                label={isDisabled ? tr("auto.a0b026ca") : tr("auto.41b05461")}
                              />
                            </td>
                            <td className="py-3.5 px-4 text-center text-warm-gray text-[11px]">
                              {user?.createdAt ? new Date(user.createdAt).toLocaleDateString(locale()) : "—"}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                {hasPermission("users.edit") && (
                                  <>
                                    <button
                                      onClick={() => handleOpenEditUserModal(user)}
                                      title={tr("auto.5b4f6fa7")}
                                      className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-charcoal dark:text-slate-200 transition-colors"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-gold" />
                                    </button>
                                    <button
                                      onClick={() => handleOpenDisableUserModal(user)}
                                      disabled={isDisabled}
                                      title={isDisabled ? tr("auto.bced2125") : tr("auto.fe43996f")}
                                      className="p-1.5 rounded-xl border border-amber-200 dark:border-amber-900/50 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                    >
                                      <UserX className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: ROLES & PERMISSIONS */}
      {activeTab === "roles" &&
        (currentRole !== "full_admin" ? (
          <div className="bg-surface dark:bg-slate-900 rounded-3xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
              <AlertOctagon className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.9030874e")}</h3>
              <p className="text-xs text-warm-gray max-w-md mx-auto mt-1">{tr("auto.4c1c68b2")}</p>
            </div>
          </div>
        ) : (
          <>
            {/* Search Bar for Roles */}
            <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="relative">
                <Search className="w-4 h-4 text-warm-gray absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={roleSearchQuery}
                  onChange={(e) => setRoleSearchQuery(e.target.value)}
                  placeholder={tr("auto.1d4bd376")}
                  className="w-full pr-10 pl-4 py-2 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
                />
              </div>
            </div>

            {/* Roles Table Container */}
            <div className="bg-surface dark:bg-slate-900 rounded-3xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
              {loading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3">
                  <LoadingSpinner />
                  <p className="text-xs text-warm-gray">{tr("auto.b2ce1c8a")}</p>
                </div>
              ) : (
                <div className="overflow-x-auto" tabIndex={0}>
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                        <th className="py-3.5 px-4">{tr("auto.ebe89f85")}</th>
                        <th className="py-3.5 px-4">{tr("auto.49e928df")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.3fdea95c")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.0dac9b2d")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.732b0b6a")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                      {filteredRoles.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-warm-gray">
                            {tr("auto.0fd39ac2")}
                          </td>
                        </tr>
                      ) : (
                        filteredRoles.map((role, idx) => {
                          if (!role) return null;
                          const roleId = getRoleId(role);
                          const roleLabel = getRoleLabel(role);
                          const roleName = role?.name || role?.id || roleId;
                          const isProtected = Boolean(
                            role?.isProtected || roleName === "full_admin" || roleId === "full_admin",
                          );
                          const countUsers = getUserCountForRole(role);

                          return (
                            <tr
                              key={roleId || `role-row-${idx}`}
                              className="hover:bg-ivory/60 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white">
                                <div className="flex items-center gap-2.5">
                                  <div className="w-8 h-8 rounded-full bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center font-bold text-charcoal dark:text-gold shrink-0">
                                    <Shield className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="font-bold">{roleLabel}</div>
                                    {role?.description && (
                                      <p className="text-[10px] text-warm-gray font-normal mt-0.5">
                                        {role.description}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-warm-gray font-mono text-xs">{roleName}</td>
                              <td className="py-3.5 px-4 text-center">
                                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                                  {countUsers} {tr("auto.4b9ba453")}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                {isProtected ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                                    <Lock className="w-3 h-3" />
                                    <span>{tr("auto.768edaa7")}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                    <span>{tr("auto.d5c4af50")}</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                <div className="flex items-center justify-center gap-2">
                                  {isProtected ? (
                                    <span className="text-[11px] text-warm-gray italic">{tr("auto.ad981c43")}</span>
                                  ) : (
                                    <>
                                      <button
                                        onClick={() => handleOpenPermissionsModal(role)}
                                        className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-charcoal dark:text-slate-200 transition-colors flex items-center gap-1.5"
                                        title={tr("auto.e64f9e1c")}
                                      >
                                        <Key className="w-3.5 h-3.5 text-gold" />
                                        <span>{tr("auto.401c3782")}</span>
                                      </button>

                                      <button
                                        onClick={() => setRoleToDelete(role)}
                                        className="p-1.5 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                                        title={tr("auto.649cb366")}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ))}

      {/* TAB 3: DATA DELETION REQUESTS */}
      {activeTab === "deletion-requests" && canApproveDeletions && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-surface dark:bg-slate-900 rounded-2xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-warm-gray">{tr("auto.e82382f5")}</label>
              <select
                value={deletionStatusFilter}
                onChange={(e) => {
                  setDeletionStatusFilter(e.target.value as "ALL" | "PENDING" | "APPROVED" | "REJECTED");
                  setDeletionPage(1);
                }}
                className="px-3 py-1.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-200 focus:outline-none focus:border-gold"
              >
                <option value="ALL">{tr("auto.3265a108")}</option>
                <option value="PENDING">{tr("auto.608823d5")}</option>
                <option value="APPROVED">{tr("auto.e1a65915")}</option>
                <option value="REJECTED">{tr("auto.8f0d2864")}</option>
              </select>
            </div>

            <button
              onClick={fetchDeletionRequests}
              className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3 self-start sm:self-auto"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDeletionRequests ? "animate-spin" : ""}`} />
              <span>{tr("auto.bfa05035")}</span>
            </button>
          </div>

          {/* Error Message */}
          {deletionError && (
            <div className="p-4 bg-red-500/15 border border-red-500/40 rounded-2xl text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
              <span>{deletionError}</span>
              <button onClick={fetchDeletionRequests} className="underline font-bold">
                {tr("auto.2e47b5f2")}
              </button>
            </div>
          )}

          {/* Table Container */}
          <div className="bg-surface dark:bg-slate-900 rounded-3xl shadow-xs border border-slate-200/80 dark:border-slate-800 p-6 space-y-4">
            {loadingDeletionRequests ? (
              <div className="py-16 flex flex-col items-center justify-center gap-3">
                <LoadingSpinner />
                <p className="text-xs text-warm-gray">{tr("auto.326f18e4")}</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto" tabIndex={0}>
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-warm-gray font-medium bg-ivory dark:bg-slate-800/50">
                        <th className="py-3.5 px-4">{tr("auto.8adba91e")}</th>
                        <th className="py-3.5 px-4">{tr("auto.3230d36f")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.d6370401")}</th>
                        <th className="py-3.5 px-4">{tr("auto.fe9f5846")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.7a898578")}</th>
                        <th className="py-3.5 px-4 text-center">{tr("auto.732b0b6a")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-charcoal dark:text-slate-200">
                      {deletionRequests.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-warm-gray">
                            {tr("auto.f0977fdb")}
                          </td>
                        </tr>
                      ) : (
                        deletionRequests.map((req) => {
                          const statusUpper = (req?.status || "").toUpperCase();
                          const isPending = statusUpper === "PENDING";
                          const isApproved = statusUpper === "APPROVED";
                          const isRejected = statusUpper === "REJECTED";

                          const customerName = req?.user?.fullName || tr("auto.2e36a1bd");
                          const customerEmail = req?.user?.email || req?.userId || "—";

                          return (
                            <tr
                              key={req?.id}
                              className="hover:bg-ivory/60 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <td className="py-3.5 px-4 font-bold text-charcoal dark:text-white">
                                <div>
                                  <p className="font-bold">{customerName}</p>
                                  <p className="text-warm-gray font-mono text-[11px] font-normal dir-ltr text-right">
                                    {customerEmail}
                                  </p>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 max-w-xs text-warm-gray">
                                {req?.reason || tr("auto.0a559597")}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                {isApproved && (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sage/15 text-sage border border-sage/30">
                                    {tr("auto.39dfdd92")}
                                  </span>
                                )}
                                {isRejected && (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-burgundy/15 text-burgundy border border-burgundy/30">
                                    {tr("auto.7eb70f32")}
                                  </span>
                                )}
                                {isPending && (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                                    {tr("auto.8aed060f")}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 max-w-xs text-warm-gray">{req?.adminNotes || "-"}</td>
                              <td className="py-3.5 px-4 text-center text-warm-gray text-[11px] font-mono">
                                {req?.createdAt ? new Date(req.createdAt).toLocaleString(locale()) : "—"}
                              </td>
                              <td className="py-3.5 px-4 text-center">
                                {isPending ? (
                                  <div className="flex items-center justify-center gap-2">
                                    <button
                                      onClick={() => {
                                        setRequestToApprove(req);
                                        setIsApproveCheckboxChecked(false);
                                      }}
                                      className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-sage text-white hover:bg-sage/90 transition-colors"
                                    >
                                      {tr("auto.c05fd18b")}
                                    </button>
                                    <button
                                      onClick={() => {
                                        setRequestToReject(req);
                                        setRejectAdminNotes("");
                                      }}
                                      className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-burgundy text-white hover:bg-burgundy/90 transition-colors"
                                    >
                                      {tr("auto.5574893f")}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] text-warm-gray italic">{tr("auto.5a3380ef")}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {deletionTotalPages > 1 && (
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-warm-gray">
                    <span>
                      {tr("auto.6d9919fa")} {deletionPage} {tr("auto.aa7099e2")} {deletionTotalPages}{" "}
                      {tr("auto.98977597")} {deletionTotalCount} {tr("auto.b0060d09")}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={deletionPage <= 1}
                        onClick={() => setDeletionPage((p) => Math.max(1, p - 1))}
                        className="btn-secondary py-1 px-3 disabled:opacity-40"
                      >
                        {tr("auto.7daee681")}
                      </button>
                      <button
                        disabled={deletionPage >= deletionTotalPages}
                        onClick={() => setDeletionPage((p) => Math.min(deletionTotalPages, p + 1))}
                        className="btn-secondary py-1 px-3 disabled:opacity-40"
                      >
                        {tr("auto.0e83a8ac")}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL: APPROVE DATA DELETION REQUEST */}
      {requestToApprove && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-full bg-burgundy/10 text-burgundy flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-heading font-bold text-lg text-charcoal dark:text-white">{tr("auto.189a8187")}</h3>
              <p className="text-xs text-warm-gray leading-relaxed">
                {tr("auto.69259cee")}{" "}
                <strong className="text-charcoal dark:text-white">
                  {requestToApprove.user?.email || requestToApprove.userId}
                </strong>
                {tr("auto.d14862b0")}
              </p>
              <div className="p-3 bg-burgundy/10 border border-burgundy/30 rounded-xl text-xs text-burgundy text-right leading-relaxed font-semibold">
                {tr("auto.b0c35083")}
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 bg-ivory dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs text-charcoal dark:text-slate-200 select-none">
              <input
                type="checkbox"
                checked={isApproveCheckboxChecked}
                onChange={(e) => setIsApproveCheckboxChecked(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-burgundy rounded shrink-0"
              />
              <span className="font-medium">{tr("auto.7e967294")}</span>
            </label>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setRequestToApprove(null);
                  setIsApproveCheckboxChecked(false);
                }}
                className="btn-secondary text-xs"
              >
                {tr("auto.1ae111f7")}
              </button>
              <button
                type="button"
                disabled={!isApproveCheckboxChecked || isApproving}
                onClick={handleApproveDeletion}
                className="btn-primary bg-burgundy hover:bg-burgundy/90 text-white text-xs flex items-center gap-2 disabled:opacity-50"
              >
                {isApproving ? <LoadingSpinner /> : tr("auto.5d1339c1")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REJECT DATA DELETION REQUEST */}
      {requestToReject && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.264cc9ab")}</h3>
              <button
                onClick={() => {
                  setRequestToReject(null);
                  setRejectAdminNotes("");
                }}
                className="text-warm-gray hover:text-charcoal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-warm-gray">
                {tr("auto.4bd813b1")}{" "}
                <strong className="text-charcoal dark:text-white">
                  {requestToReject.user?.email || requestToReject.userId}
                </strong>
              </p>

              <div>
                <label className="block font-medium text-warm-gray mb-1.5">{tr("auto.602dccb6")}</label>
                <textarea
                  rows={3}
                  value={rejectAdminNotes}
                  onChange={(e) => setRejectAdminNotes(e.target.value)}
                  placeholder={tr("auto.dfce8348")}
                  className="w-full p-2.5 bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-charcoal dark:text-slate-100 focus:outline-none focus:border-gold"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setRequestToReject(null);
                  setRejectAdminNotes("");
                }}
                className="btn-secondary text-xs"
              >
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                disabled={isRejecting}
                onClick={handleRejectDeletion}
                className="btn-primary bg-burgundy hover:bg-burgundy/90 text-white text-xs flex items-center gap-2"
              >
                {isRejecting ? <LoadingSpinner /> : tr("auto.4bce8958")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}

      {/* MODAL: ADD USER */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-gold">
                  <Shield className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-bold text-lg text-charcoal dark:text-white">{tr("auto.260caacc")}</h3>
              </div>

              <button
                onClick={() => setIsUserModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-ivory dark:hover:bg-slate-800 text-warm-gray transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleUserFormSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.27694d66")}</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={userFormData.name}
                    onChange={(e) => setUserFormData({ ...userFormData, name: e.target.value })}
                    aria-label={tr("auto.27694d66")}
                    className="w-full pr-9 pl-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                  />
                  <UserIcon className="w-4 h-4 text-warm-gray absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.9c86d7a3")}</label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    value={userFormData.password}
                    onChange={(e) => setUserFormData({ ...userFormData, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full pr-9 pl-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                  />
                  <Lock className="w-4 h-4 text-warm-gray absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.f6c1a2a2")}</label>
                <select
                  value={newUserRoleId}
                  onChange={(e) =>
                    setUserFormData({
                      ...userFormData,
                      roleId: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                >
                  {safeRoles.map((r, idx) => {
                    const rId = r.id || r.name || "";
                    const rLabel = getRoleLabel(r);
                    return (
                      <option key={rId || `role-option-${idx}`} value={rId}>
                        {rLabel} ({r.name})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setIsUserModalOpen(false)} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingUser}
                  className="btn-primary text-xs flex items-center gap-2"
                >
                  {isSubmittingUser ? (
                    <LoadingSpinner />
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{tr("auto.49e108c4")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT USER */}
      {isEditUserModalOpen && editingUser && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-gold">
                  <Pencil className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-bold text-lg text-charcoal dark:text-white">{tr("auto.186022f6")}</h3>
              </div>

              <button
                onClick={() => {
                  setIsEditUserModalOpen(false);
                  setEditingUser(null);
                }}
                className="p-1.5 rounded-full hover:bg-ivory dark:hover:bg-slate-800 text-warm-gray transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleEditUserSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.27694d66")}</label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={editFormData.name}
                    onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                    aria-label={tr("auto.27694d66")}
                    className="w-full pr-9 pl-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                  />
                  <UserIcon className="w-4 h-4 text-warm-gray absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.58be4b86")}</label>
                <div className="relative">
                  <input
                    type="email"
                    disabled
                    value={editingUser.email || ""}
                    className="w-full pr-9 pl-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-warm-gray text-xs focus:outline-none dir-ltr text-right cursor-not-allowed"
                  />
                  <Mail className="w-4 h-4 text-warm-gray absolute right-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.f6c1a2a2")}</label>
                <select
                  value={editFormData.roleId}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      roleId: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                >
                  {safeRoles.map((r, idx) => {
                    const rId = r.id || r.name || "";
                    const rLabel = getRoleLabel(r);
                    return (
                      <option key={rId || `edit-role-option-${idx}`} value={rId}>
                        {rLabel} ({r.name})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.b2b02f17")}</label>
                <select
                  value={editFormData.isActive ? "active" : "inactive"}
                  onChange={(e) =>
                    setEditFormData({
                      ...editFormData,
                      isActive: e.target.value === "active",
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                >
                  <option value="active">{tr("auto.5752dcae")}</option>
                  <option value="inactive">{tr("auto.dd27eb7a")}</option>
                </select>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditUserModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="btn-secondary text-xs"
                >
                  {tr("auto.e776b020")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEditUser}
                  className="btn-primary text-xs flex items-center gap-2"
                >
                  {isSubmittingEditUser ? (
                    <LoadingSpinner />
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{tr("auto.33081e44")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DISABLE USER CONFIRMATION */}
      {userToDisable && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-sm overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <UserX className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.98cee7eb")}</h3>
              <p className="text-xs text-warm-gray leading-relaxed">
                {tr("auto.ef1a63fc")}{" "}
                <strong className="text-charcoal dark:text-slate-100">
                  '{userToDisable.fullName || userToDisable.name}'
                </strong>{" "}
                ({userToDisable.email}
                {tr("auto.1000e591")}
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button type="button" onClick={() => setUserToDisable(null)} className="btn-secondary text-xs w-full">
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                disabled={isDisablingUser}
                onClick={handleDisableUserConfirm}
                className="btn-primary bg-amber-600 hover:bg-amber-700 text-white border-none text-xs w-full flex items-center justify-center gap-2"
              >
                {isDisablingUser ? <LoadingSpinner /> : tr("auto.fe43996f")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW ROLE */}
      {isRoleModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-gold">
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="font-heading font-bold text-lg text-charcoal dark:text-white">{tr("auto.cb5d1da0")}</h3>
              </div>

              <button
                onClick={() => setIsRoleModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-ivory dark:hover:bg-slate-800 text-warm-gray transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleRoleFormSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.603ba1dc")}</label>
                <input
                  type="text"
                  required
                  value={roleFormData.description}
                  onChange={(e) => setRoleFormData({ ...roleFormData, description: e.target.value })}
                  aria-label={tr("auto.603ba1dc")}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-warm-gray mb-1.5">{tr("auto.28784231")}</label>
                <input
                  type="text"
                  required
                  value={roleFormData.name}
                  onChange={(e) => handleRoleNameChange(e.target.value)}
                  aria-label={tr("auto.28784231")}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-ivory dark:bg-slate-800 text-charcoal dark:text-slate-100 text-xs focus:outline-none focus:border-gold font-mono dir-ltr text-right"
                />
                <p className="text-[11px] text-warm-gray mt-1">{tr("auto.10a02f67")}</p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button type="button" onClick={() => setIsRoleModalOpen(false)} className="btn-secondary text-xs">
                  {tr("auto.e776b020")}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRole}
                  className="btn-primary text-xs flex items-center gap-2"
                >
                  {isSubmittingRole ? (
                    <LoadingSpinner />
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>{tr("auto.761fb59f")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: DELETE ROLE CONFIRMATION */}
      {roleToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-sm overflow-hidden p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-heading font-bold text-base text-charcoal dark:text-white">{tr("auto.10731080")}</h3>
              <p className="text-xs text-warm-gray">
                {tr("auto.8cac5db0")}{" "}
                <strong className="text-charcoal dark:text-slate-100">'{getRoleLabel(roleToDelete)}'</strong>
                {tr("auto.57df2b0a")}
              </p>
            </div>

            <div className="pt-2 flex items-center justify-center gap-3">
              <button type="button" onClick={() => setRoleToDelete(null)} className="btn-secondary text-xs w-full">
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                disabled={isDeletingRole}
                onClick={handleDeleteRoleConfirm}
                className="btn-primary bg-red-600 hover:bg-red-700 text-white border-none text-xs w-full flex items-center justify-center gap-2"
              >
                {isDeletingRole ? <LoadingSpinner /> : tr("auto.649cb366")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE ROLE PERMISSIONS */}
      {isPermissionsModalOpen && selectedRoleForPermissions && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-surface dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ivory dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-charcoal dark:text-gold">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-charcoal dark:text-white flex items-center gap-2">
                    <span>
                      {tr("auto.97ee02d1")} {getRoleLabel(selectedRoleForPermissions)}
                    </span>
                    <span className="font-mono text-xs text-warm-gray font-normal bg-ivory dark:bg-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                      {selectedRoleForPermissions.name}
                    </span>
                  </h3>
                  <p className="text-[11px] text-warm-gray mt-0.5">{tr("auto.2d0048af")}</p>
                </div>
              </div>

              <button
                onClick={() => setIsPermissionsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-ivory dark:hover:bg-slate-800 text-warm-gray transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-3 bg-ivory/50 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 shrink-0 text-xs text-warm-gray">
              {tr("auto.3ef4538c")}{" "}
              <strong className="text-charcoal dark:text-gold">{selectedPermissionIds.length}</strong>{" "}
              {tr("auto.133e19f3")}
            </div>

            {/* Permissions Content Body */}
            <div className="p-6 overflow-y-auto space-y-4 grow">
              {loadingPermissions ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <LoadingSpinner />
                  <p className="text-xs text-warm-gray">{tr("auto.819ddd93")}</p>
                </div>
              ) : permissionGroups.length === 0 ? (
                <div className="text-center py-10 text-warm-gray text-xs">{tr("auto.579e29eb")}</div>
              ) : (
                permissionGroups.map((group, groupIdx) => {
                  const dept = group.department;
                  const isCollapsed = collapsedSections[dept];
                  const groupPermIds = group.permissions.map((p) => p.id || p.key).filter(Boolean) as string[];
                  const selectedInGroupCount = groupPermIds.filter((id) => selectedPermissionIds.includes(id)).length;
                  const allInGroupSelected = groupPermIds.length > 0 && selectedInGroupCount === groupPermIds.length;

                  return (
                    <div
                      key={`dept-group-${dept}-${groupIdx}`}
                      className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-surface dark:bg-slate-900"
                    >
                      {/* Department Accordion Header */}
                      <div
                        className="px-4 py-3 bg-ivory dark:bg-slate-800/80 flex items-center justify-between cursor-pointer select-none border-b border-slate-100 dark:border-slate-800"
                        onClick={() => toggleSectionCollapse(dept)}
                      >
                        <div className="flex items-center gap-2.5">
                          <Layers className="w-4 h-4 text-warm-gray dark:text-gold" />
                          <span className="font-bold text-xs text-charcoal dark:text-white">{dept}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface dark:bg-slate-900 text-warm-gray border border-slate-200 dark:border-slate-700">
                            {selectedInGroupCount} / {group.permissions.length}
                          </span>
                        </div>

                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => toggleSectionSelectAll(group)}
                            className="text-[11px] font-semibold text-charcoal dark:text-slate-300 hover:text-gold dark:hover:text-gold transition-colors px-2 py-1 rounded hover:bg-surface dark:hover:bg-slate-700"
                          >
                            {allInGroupSelected ? tr("auto.ddcf6780") : tr("auto.dc42087e")}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleSectionCollapse(dept)}
                            className="p-1 rounded text-warm-gray hover:bg-surface dark:hover:bg-slate-700"
                          >
                            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {/* Department Permissions Grid */}
                      {!isCollapsed && (
                        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {group.permissions.map((perm, permIdx) => {
                            const pKey = perm.id || perm.key;
                            if (!pKey) return null;
                            const isChecked = selectedPermissionIds.includes(pKey);

                            return (
                              <label
                                key={`perm-item-${pKey}-${permIdx}`}
                                className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                                  isChecked
                                    ? "border-gold/80 bg-gold/5 dark:border-gold/60 dark:bg-gold/10 text-charcoal dark:text-white font-medium"
                                    : "border-slate-200 dark:border-slate-800 bg-surface dark:bg-slate-900 text-warm-gray hover:border-slate-300"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  className="sr-only"
                                  checked={isChecked}
                                  onChange={() => togglePermissionSelect(pKey)}
                                />
                                <div className="mt-0.5 shrink-0 text-gold">
                                  {isChecked ? (
                                    <CheckSquare className="w-4 h-4 text-gold" />
                                  ) : (
                                    <Square className="w-4 h-4 text-warm-gray" />
                                  )}
                                </div>
                                <div className="space-y-0.5">
                                  <div className="font-bold text-charcoal dark:text-slate-100">
                                    {perm.description || perm.key}
                                  </div>
                                  <div className="font-mono text-[10px] text-warm-gray">{perm.key}</div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
              <button type="button" onClick={() => setIsPermissionsModalOpen(false)} className="btn-secondary text-xs">
                {tr("auto.e776b020")}
              </button>
              <button
                type="button"
                disabled={isSavingPermissions || loadingPermissions}
                onClick={handleSaveRolePermissions}
                className="btn-primary text-xs flex items-center gap-2"
              >
                {isSavingPermissions ? (
                  <LoadingSpinner />
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    <span>{tr("auto.e9c886c8")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagementPage;
