import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";
import { BillingView } from "./components/BillingView";
import { CustomersVehiclesView } from "./components/CustomersVehiclesView";
import { DashboardView } from "./components/DashboardView";
import { InventoryView } from "./components/InventoryView";
import { LoansView } from "./components/LoansView";
import { AccountsView, ExpensesView, PurchasesView, SuppliersView } from "./components/OperationsViews";
import { OtherIncomeView } from "./components/OtherIncomeView";
import { ReportsView } from "./components/ReportsView";
import { SettingsView } from "./components/SettingsView";
import { SetupWizardModal } from "./components/SetupWizardModal";
import { Field, Modal } from "./components/UI";
import { UsersView } from "./components/UsersView";
import {
  DEFAULT_BUSINESS_SETTINGS,
  fullPermissions,
  standardUserPermissions
} from "./config/businessTemplates";
import { clearSyncedQueue, getPendingSync, getSyncMeta, saveSyncMeta } from "./offlineDB";
import { useOfflineCollection } from "./useOfflineCollection";
import { dateOf, getToday, money, number } from "./utils/finance";
import { API_BASE, getAuthHeaders } from "./utils/invoiceShare";

const makeId = (prefix) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const initialUsers = [
  {
    id: 1,
    client_id: "user-1",
    name: "Shop Admin",
    email: "admin@bizmanager.local",
    role: "Admin / Manager",
    status: "Active",
    permissions: fullPermissions()
  },
  {
    id: 2,
    client_id: "user-2",
    name: "User 1",
    email: "",
    role: "User 1",
    status: "Active",
    permissions: standardUserPermissions()
  },
  {
    id: 3,
    client_id: "user-3",
    name: "User 2",
    email: "",
    role: "User 2",
    status: "Active",
    permissions: standardUserPermissions()
  }
];

const NAV_GROUPS = [
  {
    heading: "WORKSPACE",
    items: [
      { id: "Dashboard", icon: "Γûª", perm: "dashboard" },
      { id: "Sales / Billing", icon: "∩╝ï", moduleKey: "sales", perm: "sales" },
      { id: "Purchases", icon: "Γç⌐", moduleKey: "purchases", perm: "purchases" },
      { id: "Stock / Inventory", icon: "Γûú", moduleKey: "inventory", perm: "inventory" }
    ]
  },
  {
    heading: "MANAGEMENT",
    items: [
      { id: "Customers & Vehicles", icon: "ΓÖÖ", moduleKey: "customers", perm: "customers" },
      { id: "Suppliers", icon: "ΓÖº", moduleKey: "suppliers", perm: "suppliers" },
      { id: "Accounts", icon: "Γùê", moduleKey: "accounts", perm: "accounts" },
      { id: "Expenses", icon: "ΓêÆ", moduleKey: "expenses", perm: "expenses" },
      { id: "Other Income", icon: "Γé¿", moduleKey: "otherIncome", perm: "otherIncome" },
      { id: "Loan Management", icon: "ΓÜû", moduleKey: "loans", perm: "loans" }
    ]
  },
  {
    heading: "INSIGHTS & ADMIN",
    items: [
      { id: "Reports", icon: "ΓûÑ", moduleKey: "reports", perm: "reports" },
      { id: "Users & Approvals", icon: "≡ƒæÑ", perm: "users" },
      { id: "Settings", icon: "ΓÜÖ", perm: "settings" }
    ]
  }
];

function App() {
  const today = getToday();
  const [page, setPage] = useState("Dashboard");
  const [settingsTab, setSettingsTab] = useState("business");

  // PIN Lock (preserves existing oilcare_admin_pin key)
  const [savedPin, setSavedPin] = useState(
    () => localStorage.getItem("oilcare_admin_pin") || ""
  );
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState("");

  // Header & Modal states
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState("sidebar");
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState("");
  const [profileEmailDraft, setProfileEmailDraft] = useState("");
  const [changePinOpen, setChangePinOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmNewPinInput, setConfirmNewPinInput] = useState("");
  const [setupWizardOpen, setSetupWizardOpen] = useState(false);
  const [notifDetailRecord, setNotifDetailRecord] = useState(null);
  const [notice, setNotice] = useState("");

  // Offline Collections (IndexedDB backed)
  const [products, setProducts, productsLoaded] = useOfflineCollection("products", []);
  const [customers, setCustomers, customersLoaded] = useOfflineCollection("customers", []);
  const [vehicles, setVehicles, vehiclesLoaded] = useOfflineCollection("vehicles", []);
  const [suppliers, setSuppliers, suppliersLoaded] = useOfflineCollection("suppliers", []);
  const [purchases, setPurchases, purchasesLoaded] = useOfflineCollection("purchases", []);
  const [expenses, setExpenses, expensesLoaded] = useOfflineCollection("expenses", []);
  const [invoices, setInvoices, invoicesLoaded] = useOfflineCollection("invoices", []);
  const [payments, setPayments, paymentsLoaded] = useOfflineCollection("payments", []);
  const [supplierPayments, setSupplierPayments, supplierPaymentsLoaded] = useOfflineCollection("supplierPayments", []);
  const [users, setUsers, usersLoaded] = useOfflineCollection("users", initialUsers);
  const [otherIncome, setOtherIncome, otherIncomeLoaded] = useOfflineCollection("otherIncome", []);
  const [loans, setLoans, loansLoaded] = useOfflineCollection("loans", []);
  const [loanInstallments, setLoanInstallments, loanInstLoaded] = useOfflineCollection("loanInstallments", []);
  const [notifications, setNotifications, notifsLoaded] = useOfflineCollection("notifications", []);
  const [settingsRecords, setSettingsRecords, settingsLoaded] = useOfflineCollection("settings", [DEFAULT_BUSINESS_SETTINGS]);

  const allLoaded =
    productsLoaded &&
    customersLoaded &&
    vehiclesLoaded &&
    suppliersLoaded &&
    purchasesLoaded &&
    expensesLoaded &&
    invoicesLoaded &&
    paymentsLoaded &&
    supplierPaymentsLoaded &&
    usersLoaded &&
    otherIncomeLoaded &&
    loansLoaded &&
    loanInstLoaded &&
    notifsLoaded &&
    settingsLoaded;

  const settings = useMemo(() => {
    const raw = settingsRecords[0] || DEFAULT_BUSINESS_SETTINGS;
    return {
      ...DEFAULT_BUSINESS_SETTINGS,
      ...raw,
      enabledModules: {
        ...DEFAULT_BUSINESS_SETTINGS.enabledModules,
        ...(raw.enabledModules || {})
      },
      optionalFields: {
        ...DEFAULT_BUSINESS_SETTINGS.optionalFields,
        ...(raw.optionalFields || {})
      },
      printSettings: {
        ...DEFAULT_BUSINESS_SETTINGS.printSettings,
        ...(raw.printSettings || {})
      },
      smsSettings: {
        ...DEFAULT_BUSINESS_SETTINGS.smsSettings,
        ...(raw.smsSettings || {})
      }
    };
  }, [settingsRecords]);

  const isUserActive = (u) =>
    u && u.is_active !== false && String(u.status || "Active").toLowerCase() !== "inactive";

  const activeUsersOnly = useMemo(
    () => users.filter((u) => isUserActive(u)),
    [users]
  );

  // Active User resolution (strictly blocks inactive users even if localStorage is tampered)
  const [activeUserId, setActiveUserId] = useState(
    () => localStorage.getItem("bizmanager_active_user_id") || ""
  );
  const [loginSelectedUserId, setLoginSelectedUserId] = useState(
    () => localStorage.getItem("bizmanager_active_user_id") || ""
  );

  const activeUser = useMemo(() => {
    const found = activeUsersOnly.find((u) => String(u.id) === String(activeUserId));
    const chosen =
      found ||
      activeUsersOnly.find((u) => u.role === "Admin / Manager" || u.role === "Admin") ||
      activeUsersOnly[0] ||
      initialUsers[0];
    const isRoleAdmin = isAdminRole(chosen);
    return {
      ...chosen,
      permissions: chosen.permissions || (isRoleAdmin ? fullPermissions() : standardUserPermissions())
    };
  }, [activeUsersOnly, activeUserId]);

  const flash = useCallback((msg) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 3500);
  }, []);

  const inactiveSessionBlocked = useMemo(() => {
    if (!allLoaded || !activeUserId) return false;
    const matched = users.find((u) => String(u.id) === String(activeUserId));
    return Boolean(matched && !isUserActive(matched));
  }, [allLoaded, users, activeUserId]);

  // =====================================
  // OFFLINE-FIRST SYNC ENGINE
  // =====================================
  const [syncStatus, setSyncStatus] = useState({
    isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
    pendingCount: 0,
    lastSyncAt: null,
    lastError: "",
    syncing: false
  });

  const refreshQueueCount = useCallback(async () => {
    try {
      const [pending, meta] = await Promise.all([getPendingSync(), getSyncMeta()]);
      setSyncStatus((prev) => ({
        ...prev,
        isOnline: navigator.onLine,
        pendingCount: pending.length,
        lastSyncAt: meta?.lastSyncAt || prev.lastSyncAt,
        lastError: meta?.lastError ?? prev.lastError
      }));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshQueueCount();
    }, 0);
    const onQueue = () => refreshQueueCount();
    const onNet = () => setSyncStatus((prev) => ({ ...prev, isOnline: navigator.onLine }));
    window.addEventListener("bizmanager:queue-updated", onQueue);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("bizmanager:queue-updated", onQueue);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
    };
  }, [refreshQueueCount]);

  const syncingRef = useRef(false);
  const runCentralSync = useCallback(async (manual = false) => {
    if (!allLoaded || !navigator.onLine || syncingRef.current) return;
    syncingRef.current = true;
    setSyncStatus((prev) => ({ ...prev, syncing: true, isOnline: true }));

    try {
      const pendingBefore = await getPendingSync();
      const safeProducts = products.map((p) => ({
        ...p,
        qty: Math.max(0, number(p.qty)),
        buy: Math.max(0, number(p.buy)),
        sale: Math.max(0, number(p.sale)),
        min: Math.max(0, number(p.min))
      }));

      const response = await fetch(`${API_BASE}/api/sync/all`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          customers,
          products: safeProducts,
          suppliers,
          expenses,
          vehicles,
          purchases,
          invoices,
          payments,
          supplierPayments,
          users,
          otherIncome,
          loans,
          loanInstallments,
          notifications,
          settings
        })
      });
      const result = await response.json();
      if (response.status === 403 && result.code === "USER_INACTIVE") {
        setIsUnlocked(false);
        setPinError(result.message || "Your account is inactive.");
        throw new Error(result.message || "Account inactive");
      }
      if (!response.ok || !result.success) {
        throw new Error(result.error || result.message || "Sync failed");
      }

      if (Array.isArray(result.users)) {
        const { merged, changed } = mergeSyncedUsers(users, result.users);
        if (changed) {
          setUsers(merged);
        }
      }

      if (pendingBefore.length > 0) {
        await clearSyncedQueue(pendingBefore.map((x) => x.id));
      }

      const nowIso = new Date().toISOString();
      await saveSyncMeta({ lastSyncAt: nowIso, lastError: "" });
      setSyncStatus((prev) => ({
        ...prev,
        isOnline: true,
        pendingCount: 0,
        lastSyncAt: nowIso,
        lastError: "",
        syncing: false
      }));
      if (manual) flash("Cloud sync completed with Neon PostgreSQL.");
    } catch (error) {
      const errMsg = error.message || "Sync error";
      await saveSyncMeta({ lastError: errMsg }).catch(() => {});
      setSyncStatus((prev) => ({
        ...prev,
        isOnline: navigator.onLine,
        lastError: errMsg,
        syncing: false
      }));
      if (manual) flash(`Offline data safe locally. Sync failed: ${errMsg}`);
    } finally {
      syncingRef.current = false;
    }
  }, [
    allLoaded,
    customers,
    products,
    suppliers,
    expenses,
    vehicles,
    purchases,
    invoices,
    payments,
    supplierPayments,
    users,
    otherIncome,
    loans,
    loanInstallments,
    notifications,
    settings,
    setUsers,
    flash
  ]);

  // Debounced auto-sync when online and data changes
  useEffect(() => {
    if (!allLoaded) return;
    const timer = window.setTimeout(() => {
      if (navigator.onLine) runCentralSync(false);
    }, 1200);
    const onOnline = () => runCentralSync(false);
    window.addEventListener("online", onOnline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
    };
  }, [allLoaded, runCentralSync]);

  // =====================================
  // MULTI-USER ACTIVITY NOTIFICATIONS
  // =====================================
  const logActivity = useCallback(
    ({ activityType, recordType, recordId, recordNumber, amount = 0, description = "" }) => {
      const notif = {
        id: makeId("notif"),
        client_id: makeId("notif"),
        userId: String(activeUser?.id || 1),
        userName: activeUser?.name || "Admin",
        activityType,
        recordType,
        recordId: String(recordId || ""),
        recordNumber: String(recordNumber || recordId || ""),
        amount: number(amount),
        description,
        isRead: false,
        createdAt: new Date().toISOString()
      };
      setNotifications((old) => [notif, ...old].slice(0, 300));
    },
    [activeUser, setNotifications]
  );

  const markNotificationRead = (id) => {
    setNotifications((old) => old.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((old) => old.map((n) => ({ ...n, isRead: true })));
  };

  const openNotificationRecord = (notif) => {
    setNotifPopoverOpen(false);
    const typePageMap = {
      invoice: "Sales / Billing",
      purchase: "Purchases",
      expense: "Expenses",
      customer: "Customers & Vehicles",
      product: "Stock / Inventory",
      otherIncome: "Other Income",
      loan: "Loan Management"
    };
    const targetPage = typePageMap[notif.recordType] || "Dashboard";
    setPage(targetPage);

    // Find actual record for instant inspection modal
    let record = null;
    if (notif.recordType === "invoice") record = invoices.find((x) => x.id === notif.recordId);
    if (notif.recordType === "purchase") record = purchases.find((x) => x.id === notif.recordId);
    if (notif.recordType === "expense") record = expenses.find((x) => x.id === notif.recordId);
    if (notif.recordType === "customer") record = customers.find((x) => x.id === notif.recordId);
    if (notif.recordType === "product") record = products.find((x) => x.id === notif.recordId);
    if (notif.recordType === "otherIncome") record = otherIncome.find((x) => x.id === notif.recordId);
    if (notif.recordType === "loan") record = loans.find((x) => x.id === notif.recordId);

    setNotifDetailRecord({ notif, record });
  };

  // =====================================
  // SETTINGS, PROFILE & BACKUP HANDLERS
  // =====================================
  const saveSettings = (nextSettings) => {
    const clean = {
      ...nextSettings,
      id: "business-settings-main",
      client_id: "business-settings-main",
      updatedAt: new Date().toISOString()
    };
    setSettingsRecords([clean]);
  };

  const updateProfile = (userId, { name, email }) => {
    const nowIso = new Date().toISOString();
    setUsers((old) =>
      old.map((u) =>
        String(u.id) === String(userId) ? { ...u, name, email, updatedAt: nowIso } : u
      )
    );
  };

  const switchUser = (user) => {
    if (!isUserActive(user)) {
      return flash(`${user?.name || "User"} is inactive and cannot log in.`);
    }
    localStorage.setItem("bizmanager_active_user_id", String(user.id));
    localStorage.setItem("bizmanager_active_user_client_id", String(user.client_id || user.id));
    setActiveUserId(String(user.id));
    setLoginUserId(String(user.id));
    setPage("Dashboard");
    flash(`Switched active session to ${user.name} (${user.role}).`);
  };

  const exportBackup = () => {
    const data = {
      application: "BizManager",
      exportedAt: new Date().toISOString(),
      settings,
      products,
      customers,
      vehicles,
      suppliers,
      purchases,
      expenses,
      invoices,
      payments,
      supplierPayments,
      otherIncome,
      loans,
      loanInstallments,
      users,
      notifications
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bizmanager-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash("Backup JSON downloaded.");
  };

  const importBackup = (file) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (Array.isArray(parsed.products)) setProducts(parsed.products);
        if (Array.isArray(parsed.customers)) setCustomers(parsed.customers);
        if (Array.isArray(parsed.vehicles)) setVehicles(parsed.vehicles);
        if (Array.isArray(parsed.suppliers)) setSuppliers(parsed.suppliers);
        if (Array.isArray(parsed.purchases)) setPurchases(parsed.purchases);
        if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
        if (Array.isArray(parsed.invoices)) setInvoices(parsed.invoices);
        if (Array.isArray(parsed.payments)) setPayments(parsed.payments);
        if (Array.isArray(parsed.supplierPayments)) setSupplierPayments(parsed.supplierPayments);
        if (Array.isArray(parsed.otherIncome)) setOtherIncome(parsed.otherIncome);
        if (Array.isArray(parsed.loans)) setLoans(parsed.loans);
        if (Array.isArray(parsed.loanInstallments)) setLoanInstallments(parsed.loanInstallments);
        if (Array.isArray(parsed.users) && parsed.users.length) setUsers(parsed.users);
        if (Array.isArray(parsed.notifications)) setNotifications(parsed.notifications);
        if (parsed.settings) saveSettings(parsed.settings);
        flash("Backup restored successfully.");
      } catch {
        flash("Invalid backup JSON file.");
      }
    };
    reader.readAsText(file);
  };

  // PIN Functions
  const maybeOpenSetup = () => {
    const hasExistingData = products.length > 0 || customers.length > 0 || invoices.length > 0;
    if (!settings.setupCompleted && !hasExistingData) {
      setSetupWizardOpen(true);
    }
  };

  function setupAdminPin(e) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) return setPinError("PIN must contain exactly 4 digits.");
    if (pinInput !== confirmPin) return setPinError("PINs do not match.");
    localStorage.setItem("oilcare_admin_pin", pinInput);
    setSavedPin(pinInput);
    setIsUnlocked(true);
    setPinInput("");
    setConfirmPin("");
    setPinError("");
    maybeOpenSetup();
  }

  async function unlockAdmin(e) {
    e.preventDefault();
    const chosen =
      users.find((u) => String(u.id) === String(loginSelectedUserId)) ||
      activeUsersOnly[0] ||
      initialUsers[0];

    if (!isUserActive(chosen)) {
      setPinError("This account is inactive and cannot log in.");
      setPinInput("");
      return;
    }

    const expectedPin = chosen?.pin ? String(chosen.pin) : savedPin;
    if (pinInput !== expectedPin) {
      setPinError("Incorrect PIN. Please try again.");
      setPinInput("");
      return;
    }

    if (navigator.onLine) {
      try {
        const res = await fetch(`${API_BASE}/api/users/verify-login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: chosen.id,
            clientId: chosen.client_id || String(chosen.id),
            pin: pinInput
          })
        });
        const data = await res.json();
        if (!res.ok || data.verified === false) {
          setPinError(data.message || "Account cannot log in.");
          setPinInput("");
          return;
        }
      } catch {
        // Offline fallback allowed for active local users
      }
    }

    localStorage.setItem("bizmanager_active_user_id", String(chosen.id));
    localStorage.setItem("bizmanager_active_user_client_id", String(chosen.client_id || chosen.id));
    setActiveUserId(String(chosen.id));
    setIsUnlocked(true);
    setPinInput("");
    setPinError("");
    maybeOpenSetup();
  }

  function lockAdmin() {
    setIsUnlocked(false);
    setPinInput("");
    setPinError("");
    setMenuOpen(false);
    setProfileOpen(false);
    setChangePinOpen(false);
  }

  function changeAdminPin(e) {
    e.preventDefault();
    if (currentPinInput !== savedPin) return flash("Current PIN is incorrect.");
    if (!/^\d{4}$/.test(newPinInput)) return flash("New PIN must contain exactly 4 digits.");
    if (newPinInput !== confirmNewPinInput) return flash("New PINs do not match.");
    localStorage.setItem("oilcare_admin_pin", newPinInput);
    setSavedPin(newPinInput);
    setCurrentPinInput("");
    setNewPinInput("");
    setConfirmNewPinInput("");
    setChangePinOpen(false);
    flash("Admin PIN updated successfully.");
  }

  const openProfileMenu = (anchor) => {
    setMenuAnchor(anchor);
    setMenuOpen((open) => (menuAnchor === anchor ? !open : true));
  };

  const openMyProfile = () => {
    setMenuOpen(false);
    setProfileNameDraft(activeUser?.name || "");
    setProfileEmailDraft(activeUser?.email || "");
    setProfileOpen(true);
  };

  const saveMyProfile = () => {
    if (!profileNameDraft.trim()) return flash("Please enter your name.");
    updateProfile(activeUser.id, {
      name: profileNameDraft.trim(),
      email: profileEmailDraft.trim()
    });
    setProfileOpen(false);
    flash("Username & profile updated everywhere.");
  };

  const canDelete = Boolean(activeUser?.permissions?.deleteRecords);

  // Loading & Lock Screen
  if (!allLoaded) {
    return (
      <div className="app-shell">
        <main className="main-area">
          <div className="page-content">Loading BizManager offline workspace...</div>
        </main>
      </div>
    );
  }

  if (!isUnlocked || inactiveSessionBlocked) {
    const isFirstTime = !savedPin;
    const defaultLoginUser =
      users.find((u) => String(u.id) === String(loginUserId || activeUserId)) ||
      users.find((u) => isUserActive(u) && isAdminRole(u)) ||
      users[0];
    const displayPinError =
      pinError ||
      (inactiveSessionBlocked
        ? "Your user account is inactive. Contact an administrator to reactivate it."
        : "");
    return (
      <div className="lock-screen">
        <form onSubmit={isFirstTime ? setupAdminPin : unlockAdmin} className="lock-card">
          <div className="lock-logo">BM</div>
          <h2 style={{ marginBottom: 6 }}>BizManager</h2>
          <p className="muted" style={{ marginBottom: 16 }}>
            {isFirstTime ? "Create your 4-digit Admin PIN" : "Select an active user & enter PIN to continue"}
          </p>
          {!isFirstTime && activeUsersOnly.length > 1 && (
            <select
              className="pin-lock-input"
              style={{ fontSize: 13, letterSpacing: 0, textAlign: "left", padding: "10px 12px" }}
              value={loginSelectedUserId || String(activeUsersOnly[0]?.id || "")}
              onChange={(e) => {
                setLoginSelectedUserId(e.target.value);
                setPinError("");
              }}
              aria-label="Select active user"
            >
              {activeUsersOnly.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            placeholder="4-digit PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
            className="pin-lock-input"
          />
          {isFirstTime && (
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              placeholder="Confirm PIN"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="pin-lock-input"
            />
          )}
          {displayPinError && <p style={{ color: "#dc3545", fontSize: 13 }}>{displayPinError}</p>}
          <button type="submit" className="btn primary full" style={{ padding: 13 }}>
            {isFirstTime ? "Set PIN & Launch BizManager" : "Unlock Software"}
          </button>
        </form>
      </div>
    );
  }

  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;
  const pendingApprovalCount = invoices.filter((i) => i.status === "Pending Approval").length;

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.moduleKey && settings.enabledModules?.[item.moduleKey] === false) return false;
      if (item.id === "Settings" || item.id === "Users & Approvals") {
        return activeUser?.role === "Admin / Manager" || activeUser?.role === "Admin" || activeUser?.permissions?.[item.perm];
      }
      if (item.perm && activeUser?.permissions?.[item.perm] === false) return false;
      return true;
    })
  })).filter((g) => g.items.length > 0);

  const renderPageContent = () => {
    switch (page) {
      case "Dashboard":
        return (
          <DashboardView
            products={products}
            purchases={purchases}
            invoices={invoices}
            payments={payments}
            supplierPayments={supplierPayments}
            expenses={expenses}
            otherIncome={otherIncome}
            loans={loans}
            loanInstallments={loanInstallments}
            users={users}
            activeUser={activeUser}
            onSwitchUser={switchUser}
            notifications={notifications}
            onMarkNotificationRead={markNotificationRead}
            onMarkAllNotificationsRead={markAllNotificationsRead}
            onOpenNotificationRecord={openNotificationRecord}
            settings={settings}
            onNavigate={(target) => setPage(target)}
          />
        );
      case "Sales / Billing":
        return (
          <BillingView
            products={products}
            setProducts={setProducts}
            customers={customers}
            setCustomers={setCustomers}
            vehicles={vehicles}
            setVehicles={setVehicles}
            invoices={invoices}
            setInvoices={setInvoices}
            setPayments={setPayments}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Stock / Inventory":
        return (
          <InventoryView
            products={products}
            setProducts={setProducts}
            settings={settings}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            flash={flash}
          />
        );
      case "Customers & Vehicles":
        return (
          <CustomersVehiclesView
            customers={customers}
            setCustomers={setCustomers}
            vehicles={vehicles}
            setVehicles={setVehicles}
            invoices={invoices}
            setInvoices={setInvoices}
            payments={payments}
            setPayments={setPayments}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Purchases":
        return (
          <PurchasesView
            products={products}
            setProducts={setProducts}
            suppliers={suppliers}
            purchases={purchases}
            setPurchases={setPurchases}
            supplierPayments={supplierPayments}
            setSupplierPayments={setSupplierPayments}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Suppliers":
        return (
          <SuppliersView
            suppliers={suppliers}
            setSuppliers={setSuppliers}
            purchases={purchases}
            supplierPayments={supplierPayments}
            settings={settings}
            canDelete={canDelete}
            makeId={makeId}
            flash={flash}
          />
        );
      case "Accounts":
        return (
          <AccountsView
            products={products}
            purchases={purchases}
            invoices={invoices}
            setInvoices={setInvoices}
            payments={payments}
            setPayments={setPayments}
            supplierPayments={supplierPayments}
            expenses={expenses}
            otherIncome={otherIncome}
            loans={loans}
            loanInstallments={loanInstallments}
            settings={settings}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Expenses":
        return (
          <ExpensesView
            expenses={expenses}
            setExpenses={setExpenses}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Other Income":
        return (
          <OtherIncomeView
            otherIncome={otherIncome}
            setOtherIncome={setOtherIncome}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Loan Management":
        return (
          <LoansView
            loans={loans}
            setLoans={setLoans}
            loanInstallments={loanInstallments}
            setLoanInstallments={setLoanInstallments}
            settings={settings}
            activeUser={activeUser}
            canDelete={canDelete}
            onLogActivity={logActivity}
            makeId={makeId}
            today={today}
            flash={flash}
          />
        );
      case "Reports":
        return (
          <ReportsView
            products={products}
            customers={customers}
            suppliers={suppliers}
            purchases={purchases}
            invoices={invoices}
            payments={payments}
            supplierPayments={supplierPayments}
            expenses={expenses}
            otherIncome={otherIncome}
            loans={loans}
            loanInstallments={loanInstallments}
            settings={settings}
          />
        );
      case "Users & Approvals":
        return (
          <UsersView
            users={users}
            setUsers={setUsers}
            activeUser={activeUser}
            onSwitchUser={switchUser}
            invoices={invoices}
            setInvoices={setInvoices}
            notifications={notifications}
            onMarkNotificationRead={markNotificationRead}
            onMarkAllNotificationsRead={markAllNotificationsRead}
            onOpenNotificationRecord={openNotificationRecord}
            settings={settings}
            makeId={makeId}
            flash={flash}
          />
        );
      case "Settings":
        return (
          <SettingsView
            key={settingsTab}
            initialTab={settingsTab}
            settings={settings}
            onSaveSettings={saveSettings}
            activeUser={activeUser}
            onUpdateProfile={updateProfile}
            onOpenChangePin={() => setChangePinOpen(true)}
            syncStatus={syncStatus}
            onManualSync={() => runCentralSync(true)}
            onExportBackup={exportBackup}
            onImportBackup={importBackup}
            flash={flash}
          />
        );
      default:
        return null;
    }
  };

  const userInitial = (activeUser?.name || "A").charAt(0).toUpperCase();
  const pageTitle = page === "Sales / Billing" ? "Sales & Create Invoice" : page;

  return (
    <div className="app-shell">
      {/* Independent Scrollable Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">BM</div>
          <div>
            <b>BizManager</b>
            <small>BUSINESS MANAGEMENT</small>
          </div>
        </div>

        <button
          type="button"
          className="shop-chip"
          onClick={() => setSetupWizardOpen(true)}
          title="Click to switch business preset"
        >
          <span className={`online-dot ${syncStatus.isOnline ? "" : "offline"}`} />
          <div style={{ textAlign: "left" }}>
            <b>{settings.businessName || "BizManager"}</b>
            <small>{settings.businessType}</small>
          </div>
        </button>

        <div className="sidebar-scroll-nav">
          {visibleNavGroups.map((group) => (
            <div className="nav-group" key={group.heading}>
              <small className="nav-heading">{group.heading}</small>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`nav-item ${page === item.id ? "active" : ""}`}
                  onClick={() => setPage(item.id)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span>{item.id}</span>
                  {item.id === "Users & Approvals" && (pendingApprovalCount > 0 || unreadNotifCount > 0) && (
                    <em>{pendingApprovalCount + unreadNotifCount}</em>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="sidebar-bottom">
          <button
            type="button"
            className="admin-avatar profile-trigger"
            title="Open profile menu"
            onClick={() => openProfileMenu("sidebar")}
          >
            {userInitial}
          </button>
          <div className="sidebar-admin-info">
            <b>{activeUser?.name || "Admin"}</b>
            <small>{activeUser?.role}</small>
          </div>
          <button
            type="button"
            className="more"
            title="More account options"
            onClick={() => openProfileMenu("sidebar")}
          >
            ΓÇóΓÇóΓÇó
          </button>
          {menuOpen && menuAnchor === "sidebar" && (
            <div className="profile-dropdown sidebar-dropdown">
              <button type="button" onClick={openMyProfile}>My Profile</button>
              <button type="button" onClick={() => { setMenuOpen(false); setSettingsTab("business"); setPage("Settings"); }}>
                Business Settings
              </button>
              <button type="button" onClick={() => { setMenuOpen(false); setSettingsTab("print"); setPage("Settings"); }}>
                Print Settings
              </button>
              <button type="button" onClick={() => { setMenuOpen(false); setChangePinOpen(true); }}>
                Change PIN
              </button>
              <div className="profile-menu-divider" />
              <button type="button" className="logout-option" onClick={lockAdmin}>
                Lock / Logout
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Independent Scrollable Main Dashboard Area */}
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="crumb">BizManager</span>
            <span className="crumb-sep">/</span>
            <b>{pageTitle}</b>
          </div>

          <div className="top-actions">
            <button
              type="button"
              className={`sync-pill ${syncStatus.isOnline ? "online" : "offline"}`}
              onClick={() => { setSettingsTab("sync"); setPage("Settings"); }}
              title={syncStatus.lastError ? `Sync error: ${syncStatus.lastError}` : "Click for Sync & Backup details"}
            >
              <span className="sync-dot" />
              {syncStatus.syncing
                ? "Syncing..."
                : syncStatus.isOnline
                  ? syncStatus.pendingCount > 0
                    ? `Online (${syncStatus.pendingCount} pending)`
                    : "Synced"
                  : `Offline (${syncStatus.pendingCount} queued)`}
            </button>

            <span className="today-label">Today ┬╖ {today}</span>

            {/* Notification Bell */}
            <div className="top-user-wrap">
              <button
                type="button"
                className="icon-button notif-btn"
                title="Activity Notifications"
                onClick={() => setNotifPopoverOpen((o) => !o)}
              >
                ≡ƒöö
                {unreadNotifCount > 0 && <span className="notif-badge">{unreadNotifCount}</span>}
              </button>
              {notifPopoverOpen && (
                <div className="notif-popover">
                  <div className="notif-popover-head">
                    <b>Activity Notifications</b>
                    {unreadNotifCount > 0 && (
                      <button type="button" className="btn light small" onClick={markAllNotificationsRead}>
                        Mark Read
                      </button>
                    )}
                  </div>
                  <div className="notif-popover-list">
                    {notifications.length === 0 ? (
                      <div className="empty">No notifications yet.</div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          type="button"
                          key={n.id}
                          className={`notif-item ${!n.isRead ? "unread" : ""}`}
                          onClick={() => {
                            markNotificationRead(n.id);
                            openNotificationRecord(n);
                          }}
                        >
                          <div>
                            <b>{n.userName}</b> ┬╖ {n.activityType}
                          </div>
                          <small>
                            {n.recordNumber} {n.amount > 0 ? `┬╖ ${money(n.amount, settings.currency)}` : ""}
                          </small>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="top-user-wrap">
              <button
                type="button"
                className="top-user-pill profile-trigger"
                title="Open profile menu"
                onClick={() => openProfileMenu("top")}
              >
                <span className="top-user">{userInitial}</span>
                <span className="top-user-name">{activeUser?.name}</span>
              </button>
              {menuOpen && menuAnchor === "top" && (
                <div className="profile-dropdown top-dropdown">
                  <button type="button" onClick={openMyProfile}>My Profile</button>
                  <button type="button" onClick={() => { setMenuOpen(false); setSettingsTab("business"); setPage("Settings"); }}>
                    Account & Settings
                  </button>
                  <button type="button" onClick={() => { setMenuOpen(false); setPage("Users & Approvals"); }}>
                    Switch User
                  </button>
                  <button type="button" onClick={() => { setMenuOpen(false); setChangePinOpen(true); }}>
                    Change PIN
                  </button>
                  <div className="profile-menu-divider" />
                  <button type="button" className="logout-option" onClick={lockAdmin}>
                    Lock / Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <h1>{pageTitle}</h1>
              <p>{settings.businessName} ┬╖ {settings.businessType}</p>
            </div>
            {page !== "Dashboard" && (
              <button type="button" className="btn light small" onClick={() => setPage("Dashboard")}>
                ΓåÉ Back to Dashboard
              </button>
            )}
          </div>

          {notice && <div className="notice">{notice}</div>}
          {renderPageContent()}

          <footer>
            BizManager ΓÇô All-in-One Business Management System
            <span>
              Offline IndexedDB active ┬╖ {syncStatus.lastSyncAt ? `Last synced: ${new Date(syncStatus.lastSyncAt).toLocaleTimeString()}` : "Local mode"}
            </span>
          </footer>
        </div>
      </main>

      {/* Initial / Quick Business Setup Modal */}
      <SetupWizardModal
        open={setupWizardOpen}
        settings={settings}
        onClose={() => setSetupWizardOpen(false)}
        onComplete={(updated) => {
          saveSettings(updated);
          setSetupWizardOpen(false);
          flash(`Configured BizManager for ${updated.businessType}.`);
        }}
      />

      {/* My Profile Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="My Profile"
        subtitle={`Logged in as ${activeUser?.role || "Admin"}`}
      >
        <div className="profile-modal-avatar">{userInitial}</div>
        <div className="form-grid">
          <Field label="Username / Display Name" value={profileNameDraft} onChange={setProfileNameDraft} />
          <Field label="Email" value={profileEmailDraft} onChange={setProfileEmailDraft} />
        </div>
        <button type="button" className="btn primary full" onClick={saveMyProfile}>
          Save Profile
        </button>
      </Modal>

      {/* Change PIN Modal */}
      <Modal
        open={changePinOpen}
        onClose={() => setChangePinOpen(false)}
        title="Change Admin PIN"
        subtitle="Enter your current PIN and choose a new 4-digit PIN."
      >
        <form onSubmit={changeAdminPin}>
          <label className="pin-field">
            <span>Current PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={currentPinInput}
              onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </label>
          <label className="pin-field">
            <span>New PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPinInput}
              onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </label>
          <label className="pin-field">
            <span>Confirm New PIN</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmNewPinInput}
              onChange={(e) => setConfirmNewPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </label>
          <button type="submit" className="btn primary full">Save New PIN</button>
        </form>
      </Modal>

      {/* Notification Record Details Modal */}
      <Modal
        open={Boolean(notifDetailRecord)}
        onClose={() => setNotifDetailRecord(null)}
        title={`Activity Detail: ${notifDetailRecord?.notif?.activityType || ""}`}
        subtitle={`Created by ${notifDetailRecord?.notif?.userName || ""} on ${notifDetailRecord?.notif?.createdAt ? new Date(notifDetailRecord.notif.createdAt).toLocaleString() : ""}`}
      >
        {notifDetailRecord && (
          <div className="report-list">
            <div><span>Record #</span><b>{notifDetailRecord.notif.recordNumber}</b></div>
            <div><span>Description</span><b>{notifDetailRecord.notif.description || "-"}</b></div>
            <div><span>Amount</span><b>{money(notifDetailRecord.notif.amount, settings.currency)}</b></div>
            {notifDetailRecord.record && (
              <div>
                <span>Saved Details</span>
                <b>
                  {notifDetailRecord.record.customer ||
                    notifDetailRecord.record.product ||
                    notifDetailRecord.record.lender ||
                    notifDetailRecord.record.title ||
                    notifDetailRecord.record.name ||
                    dateOf(notifDetailRecord.record.date)}
                </b>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default App;
