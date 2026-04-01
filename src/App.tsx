import { useEffect, useMemo, useRef, useState } from "react";
import {
  db,
  type DatabaseState,
  type MenuItem,
} from "./lib/casaDb";
import { cn } from "./utils/cn";
import { updateMetaTags, initLazyLoading, trackPageView } from "./utils/seo";

type RouteView = "site" | "admin";
type NoticeTone = "success" | "error" | "info";
type AdminPanelTab = "backup" | "hero" | "story" | "menu" | "beverages" | "desserts" | "todays-menu" | "footer" | "stats" | "slots" | "reservations" | "users";

interface Notice {
  text: string;
  tone: NoticeTone;
}

const emptyUser = {
  username: "",
  password: "",
  displayName: "",
};

const emptyLogin = {
  username: "",
  password: "",
};

function App() {
  const [state, setState] = useState<DatabaseState>(() => db.loadState());
  const [route, setRoute] = useState<RouteView>(() =>
    window.location.pathname.startsWith("/admin") ? "admin" : "site"
  );
  const [activeHover, setActiveHover] = useState<MenuItem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loginForm, setLoginForm] = useState(emptyLogin);
  const [selectedRestoreId, setSelectedRestoreId] = useState<string | null>(null);
  const [adminPanelTab, setAdminPanelTab] = useState<AdminPanelTab>("backup");
  const [newUserForm, setNewUserForm] = useState(emptyUser);
  const [passwordChangeForm, setPasswordChangeForm] = useState({ current: "", new: "" });
  const [reservationForm, setReservationForm] = useState({
    name: "",
    email: "",
    phone: "",
    slotId: "",
    guests: 2,
  });
  const [newSlotForm, setNewSlotForm] = useState({
    date: new Date().toISOString().split("T")[0],
    time: "12:00",
    capacity: 10,
  });
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 });
  const [hoverImagePosition, setHoverImagePosition] = useState<{ x: number; y: number } | null>(null);
  const [showCustomCursor, setShowCustomCursor] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const noticeTimer = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sessionUser = useMemo(() => db.getSessionUser(state), [state]);

  // Initialize SEO and lazy loading on mount
  useEffect(() => {
    // Update meta tags with current site data
    updateMetaTags({
      title: `${state.hero.heading} - ${state.hero.subheading}`,
      description: state.hero.description || "Verde Hut - Premium Lounge & Cafe in Portugal",
      keywords: ["Verde Hut", "Portugal cafe", "Lisbon lounge", "fine dining", "restaurant Portugal", "Portuguese cuisine"],
      canonical: window.location.origin + window.location.pathname,
      ogImage: state.hero.imageUrl || `${window.location.origin}/og-image.jpg`,
    });
    
    // Initialize lazy loading for images
    initLazyLoading();
    
    // Track page view
    trackPageView(window.location.pathname);
  }, []); // Run once on mount
  
  // Update SEO when hero content changes
  useEffect(() => {
    if (route === "site") {
      updateMetaTags({
        title: `${state.hero.heading} - ${state.hero.subheading} | Verde Hut Portugal`,
        description: state.hero.description || "Verde Hut - Premium Lounge & Cafe in Portugal",
        keywords: ["Verde Hut", "Portugal cafe", "Lisbon lounge", "fine dining", "restaurant Portugal", "Portuguese cuisine"],
        canonical: window.location.origin + window.location.pathname,
        ogImage: state.hero.imageUrl || `${window.location.origin}/og-image.jpg`,
      });
    }
  }, [state.hero.heading, state.hero.subheading, state.hero.description, state.hero.imageUrl, route]);
  
  useEffect(() => {
    const handlePopState = () => {
      setRoute(window.location.pathname.startsWith("/admin") ? "admin" : "site");
      // Track route change
      trackPageView(window.location.pathname);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Auto-save functionality - saves 2 seconds after last change
  useEffect(() => {
    if (hasUnsavedChanges && route === "admin") {
      const autoSaveTimer = setTimeout(() => {
        handleSaveChanges();
      }, 2000);
      return () => clearTimeout(autoSaveTimer);
    }
  }, [hasUnsavedChanges, route]);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) {
        window.clearTimeout(noticeTimer.current);
      }
    };
  }, []);

  function showNotice(text: string, tone: NoticeTone) {
    setNotice({ text, tone });
    if (noticeTimer.current) {
      window.clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3000);
  }

  function handleLogin() {
    const user = db.login(state, loginForm.username, loginForm.password);
    if (user) {
      setState(db.loadState());
      setLoginForm(emptyLogin);
      showNotice("Welcome back!", "success");
    } else {
      showNotice("Invalid credentials", "error");
    }
  }

  function handleLogout() {
    db.logout(state);
    setState(db.loadState());
    setHasUnsavedChanges(false);
    showNotice("Logged out successfully", "info");
  }

  function handleSaveChanges() {
    db.saveState(state);
    setHasUnsavedChanges(false);
    showNotice("All changes saved successfully!", "success");
  }

  function handleCreateUser() {
    if (!newUserForm.username || !newUserForm.password) {
      showNotice("Please fill all fields", "error");
      return;
    }
    const user = db.createUser(state, newUserForm.username, newUserForm.password, newUserForm.displayName);
    if (user) {
      setState(db.loadState());
      setNewUserForm(emptyUser);
      showNotice("User created successfully", "success");
    } else {
      showNotice("Username already exists", "error");
    }
  }

  function handleChangePassword() {
    if (!sessionUser) return;
    const success = db.changePassword(state, sessionUser.username, passwordChangeForm.current, passwordChangeForm.new);
    if (success) {
      setState(db.loadState());
      setPasswordChangeForm({ current: "", new: "" });
      showNotice("Password changed successfully", "success");
    } else {
      showNotice("Current password is incorrect", "error");
    }
  }

  function handleCreateBackup() {
    const backup = db.createBackup(state);
    setState(db.loadState());
    showNotice(`Backup created: ${backup.fileName}`, "success");
  }

  function handleDownloadBackup(backup: any) {
    db.downloadBackup(backup);
    showNotice("Backup downloaded", "success");
  }

  function handleUploadBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        const result = db.uploadBackup(state, json);
        setState(db.loadState());
        if (result.error) {
          showNotice(result.error, "error");
        } else {
          showNotice(`Backup uploaded successfully`, "success");
        }
      } catch {
        showNotice("Invalid backup file", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleRestoreBackup() {
    if (!selectedRestoreId) {
      showNotice("Please select a backup to restore", "error");
      return;
    }
    const success = db.restoreBackup(state, selectedRestoreId);
    if (success) {
      setState(db.loadState());
      showNotice("Backup restored successfully", "success");
    } else {
      showNotice("Failed to restore backup", "error");
    }
  }

  function handleAddSlot() {
    const slot = db.addTimeSlot(state, newSlotForm.date, newSlotForm.time, newSlotForm.capacity);
    if (slot) {
      setState(db.loadState());
      setNewSlotForm({
        date: new Date().toISOString().split("T")[0],
        time: "12:00",
        capacity: 10,
      });
      showNotice("Time slot added", "success");
    }
  }

  function handleRemoveSlot(slotId: string) {
    db.removeTimeSlot(state, slotId);
    setState(db.loadState());
    showNotice("Time slot removed", "info");
  }

  function handleReservationSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reservationForm.name || !reservationForm.email || !reservationForm.phone || !reservationForm.slotId) {
      showNotice("Please fill all fields", "error");
      return;
    }
    const reservation = db.createReservation(state, reservationForm);
    if (reservation) {
      setState(db.loadState());
      setReservationForm({ name: "", email: "", phone: "", slotId: "", guests: 2 });
      showNotice("Reservation created successfully", "success");
    } else {
      showNotice("Failed to create reservation", "error");
    }
  }

  function handleCancelReservation(reservationId: string) {
    db.cancelReservation(state, reservationId);
    setState(db.loadState());
    showNotice("Reservation cancelled", "info");
  }

  function handleUpdateHero(field: string, value: string) {
    db.updateHero(state, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleUpdateStory(field: string, value: string) {
    db.updateStory(state, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleUpdateFooter(field: string, value: string) {
    db.updateFooter(state, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleAddStat() {
    db.addStat(state, "New Stat", "0", "Description");
    setState(db.loadState());
    setHasUnsavedChanges(true);
    showNotice("Stat added", "success");
  }

  function handleUpdateStat(statId: string, field: string, value: string) {
    db.updateStat(state, statId, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleRemoveStat(statId: string) {
    db.removeStat(state, statId);
    setState(db.loadState());
    showNotice("Stat removed", "info");
  }

  function handleAddMenuItem(sectionId: string) {
    db.addMenuItem(state, sectionId, "New Item", "Description", "Category");
    setState(db.loadState());
    showNotice("Item added", "success");
  }

  function handleUpdateMenuItem(itemId: string, field: string, value: string) {
    db.updateMenuItem(state, itemId, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleRemoveMenuItem(itemId: string) {
    db.removeMenuItem(state, itemId);
    setState(db.loadState());
    showNotice("Item removed", "info");
  }

  function handleAddMenuSection(type: "beverages" | "desserts" | "todays-menu") {
    db.addMenuSection(state, type as any, "New Section", "Description");
    setState(db.loadState());
    showNotice("Section added", "success");
  }

  function handleUpdateMenuSection(sectionId: string, field: string, value: string) {
    db.updateMenuSection(state, sectionId, { [field]: value });
    setState(db.loadState());
    setHasUnsavedChanges(true);
  }

  function handleRemoveMenuSection(sectionId: string) {
    db.removeMenuSection(state, sectionId);
    setState(db.loadState());
    showNotice("Section removed", "info");
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, itemType: string, itemId?: string) {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const imageUrl = event.target?.result as string;
      
      if (itemType === "hero") {
        handleUpdateHero("imageUrl", imageUrl);
      } else if (itemType === "story") {
        handleUpdateStory("imageUrl", imageUrl);
      } else if (itemType === "menuItem" && itemId) {
        handleUpdateMenuItem(itemId, "imageUrl", imageUrl);
      }
      
      showNotice("Image uploaded successfully", "success");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  const availableSlots = useMemo(() => {
    return state.timeSlots.filter(slot => {
      const reservations = state.reservations.filter(r => r.slotId === slot.id && r.status !== "cancelled");
      return reservations.length < slot.capacity;
    });
  }, [state.timeSlots, state.reservations]);

  if (route === "admin") {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-100">
        {/* Top Bar */}
        <div className="fixed top-0 left-0 right-0 h-14 bg-stone-900/80 backdrop-blur-md border-b border-amber-500/20 flex items-center justify-between px-4 z-50">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-amber-500">Verde Hut</h1>
            <span className="text-sm text-stone-400">Control Room</span>
          </div>
          <div className="flex items-center gap-3">
            {sessionUser ? (
              <>
                <button
                  onClick={handleSaveChanges}
                  className={`px-4 py-2 text-sm rounded-lg transition-colors ${hasUnsavedChanges ? 'bg-green-600 hover:bg-green-700 text-white' : 'bg-stone-700 text-stone-400 cursor-not-allowed'}`}
                  disabled={!hasUnsavedChanges}
                >
                  💾 Save Changes
                </button>
                <span className="text-sm text-stone-300">Welcome, {sessionUser.displayName || sessionUser.username}</span>
                <button
                  onClick={handleLogout}
                  className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors"
                >
                  Logout
                </button>
              </>
            ) : (
              <span className="text-sm text-stone-400">Not logged in</span>
            )}
          </div>
        </div>

        <div className="flex pt-14">
          {/* Sidebar - ChatGPT Style */}
          <div className="fixed left-0 top-14 bottom-0 w-64 bg-stone-900/50 border-r border-amber-500/10 overflow-y-auto">
            <div className="p-3 space-y-1">
              <button
                onClick={() => setAdminPanelTab("backup")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "backup" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📦 Backup
              </button>
              <button
                onClick={() => setAdminPanelTab("hero")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "hero" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                🏠 Hero
              </button>
              <button
                onClick={() => setAdminPanelTab("story")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "story" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📖 Story
              </button>
              <button
                onClick={() => setAdminPanelTab("menu")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "menu" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                🍽️ Menu
              </button>
              <button
                onClick={() => setAdminPanelTab("todays-menu")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "todays-menu" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📋 Today's Menu
              </button>
              <button
                onClick={() => setAdminPanelTab("beverages")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "beverages" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                🍹 Beverages
              </button>
              <button
                onClick={() => setAdminPanelTab("desserts")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "desserts" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                🍰 Desserts
              </button>
              <button
                onClick={() => setAdminPanelTab("slots")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "slots" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                🕐 Slots
              </button>
              <button
                onClick={() => setAdminPanelTab("reservations")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "reservations" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📅 Reservations
              </button>
              <button
                onClick={() => setAdminPanelTab("footer")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "footer" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📍 Footer
              </button>
              <button
                onClick={() => setAdminPanelTab("stats")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "stats" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                📊 Stats
              </button>
              <button
                onClick={() => setAdminPanelTab("users")}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-sm transition-colors",
                  adminPanelTab === "users" ? "bg-amber-600/20 text-amber-500" : "text-stone-300 hover:bg-stone-800"
                )}
              >
                👥 Users
              </button>
            </div>
          </div>

          {/* Main Content */}
          <div className="ml-64 flex-1 p-8">
            {!sessionUser ? (
              <div className="max-w-md mx-auto mt-20">
                <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-8 border border-amber-500/20">
                  <h2 className="text-2xl font-bold text-amber-500 mb-6 text-center">Admin Login</h2>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-stone-400 mb-2">Username</label>
                      <input
                        type="text"
                        value={loginForm.username}
                        onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        placeholder="Enter username"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-stone-400 mb-2">Password</label>
                      <input
                        type="password"
                        value={loginForm.password}
                        onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                        className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        placeholder="Enter password"
                      />
                    </div>
                    <button
                      onClick={handleLogin}
                      className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors"
                    >
                      Login
                    </button>
                    <p className="text-xs text-stone-500 text-center mt-4">
                      Default: admin / admin123
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                {adminPanelTab === "backup" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Backup & Restore</h2>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                        <h3 className="text-lg font-semibold text-stone-100 mb-4">Create Backup</h3>
                        <button
                          onClick={handleCreateBackup}
                          className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors"
                        >
                          Create Backup
                        </button>
                      </div>

                      <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                        <h3 className="text-lg font-semibold text-stone-100 mb-4">Upload Backup</h3>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".json"
                          onChange={handleUploadBackup}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>
                    </div>

                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                      <h3 className="text-lg font-semibold text-stone-100 mb-4">Restore Backup</h3>
                      {state.backups.length === 0 ? (
                        <p className="text-stone-400 text-sm">No backups available</p>
                      ) : (
                        <div className="space-y-3">
                          {state.backups.map((backup) => (
                            <div
                              key={backup.id}
                              className={cn(
                                "p-4 rounded-lg border cursor-pointer transition-colors",
                                selectedRestoreId === backup.id
                                  ? "bg-amber-600/20 border-amber-500"
                                  : "bg-stone-800 border-stone-700 hover:border-amber-500/50"
                              )}
                              onClick={() => setSelectedRestoreId(backup.id)}
                            >
                              <div className="flex items-center justify-between">
                                <div>
                                  <p className="font-medium text-stone-100">{backup.fileName}</p>
                                  <p className="text-xs text-stone-400">{new Date(backup.createdAt).toLocaleString()}</p>
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadBackup(backup);
                                  }}
                                  className="px-3 py-1 text-xs bg-stone-700 hover:bg-stone-600 rounded transition-colors"
                                >
                                  Download
                                </button>
                              </div>
                            </div>
                          ))}
                          <button
                            onClick={handleRestoreBackup}
                            className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors mt-4"
                          >
                            Restore Selected
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {adminPanelTab === "hero" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Hero Section</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Heading</label>
                        <input
                          type="text"
                          value={state.hero.heading}
                          onChange={(e) => handleUpdateHero("heading", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Subheading</label>
                        <input
                          type="text"
                          value={state.hero.subheading}
                          onChange={(e) => handleUpdateHero("subheading", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Description</label>
                        <textarea
                          value={state.hero.description}
                          onChange={(e) => handleUpdateHero("description", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          rows={3}
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">CTA Button Text</label>
                        <input
                          type="text"
                          value={state.hero.ctaText}
                          onChange={(e) => handleUpdateHero("ctaText", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Background Image URL</label>
                        <input
                          type="text"
                          value={state.hero.imageUrl}
                          onChange={(e) => handleUpdateHero("imageUrl", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 mb-2"
                          placeholder="https://example.com/image.jpg"
                        />
                        <div className="flex items-center gap-2">
                          <label className="px-4 py-2 bg-stone-700 hover:bg-stone-600 rounded-lg cursor-pointer text-sm transition-colors">
                            Browse Image
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleImageUpload(e, "hero")}
                              className="hidden"
                            />
                          </label>
                          {state.hero.imageUrl && (
                            <img src={state.hero.imageUrl} alt="Preview" className="h-20 rounded-lg object-cover" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {adminPanelTab === "story" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Story Section</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Heading</label>
                        <input
                          type="text"
                          value={state.story.heading}
                          onChange={(e) => handleUpdateStory("heading", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Description</label>
                        <textarea
                          value={state.story.description}
                          onChange={(e) => handleUpdateStory("description", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          rows={4}
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Image URL</label>
                        <input
                          type="text"
                          value={state.story.imageUrl}
                          onChange={(e) => handleUpdateStory("imageUrl", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 mb-2"
                          placeholder="https://example.com/image.jpg"
                        />
                        <div className="flex items-center gap-2">
                          <label className="px-4 py-2 bg-stone-700 hover:bg-stone-600 rounded-lg cursor-pointer text-sm transition-colors">
                            Browse Image
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleImageUpload(e, "story")}
                              className="hidden"
                            />
                          </label>
                          {state.story.imageUrl && (
                            <img src={state.story.imageUrl} alt="Preview" className="h-20 rounded-lg object-cover" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {adminPanelTab === "beverages" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Beverages Section</h2>
                    
                    {state.menuSections.filter(s => s.type === "beverages").map((section) => (
                      <div key={section.id} className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-stone-100">Edit Section</h3>
                          <button
                            onClick={() => handleRemoveMenuSection(section.id)}
                            className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                          >
                            Remove Section
                          </button>
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Heading</label>
                          <input
                            type="text"
                            value={section.heading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "heading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Accent Heading</label>
                          <input
                            type="text"
                            value={section.accentHeading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "accentHeading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Description</label>
                          <textarea
                            value={section.description}
                            onChange={(e) => handleUpdateMenuSection(section.id, "description", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            rows={3}
                          />
                        </div>

                        <div className="pt-4 border-t border-stone-700">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="font-semibold text-stone-100">Menu Items</h4>
                            <button
                              onClick={() => handleAddMenuItem(section.id)}
                              className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors"
                            >
                              Add Item
                            </button>
                          </div>

                          <div className="space-y-4">
                            {section.items.map((item) => (
                              <div key={item.id} className="p-4 bg-stone-800 rounded-lg space-y-3">
                                <div className="flex items-center justify-between">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "name", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  />
                                  <button
                                    onClick={() => handleRemoveMenuItem(item.id)}
                                    className="ml-2 px-3 py-2 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                                  >
                                    Remove
                                  </button>
                                </div>

                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "description", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Description"
                                />

                                <input
                                  type="text"
                                  value={item.category}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "category", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Category (e.g., Signature, Classic)"
                                />

                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={item.imageUrl}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "imageUrl", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                    placeholder="Image URL"
                                  />
                                  <label className="px-3 py-2 bg-stone-600 hover:bg-stone-500 rounded-lg cursor-pointer text-xs transition-colors">
                                    Browse
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => handleImageUpload(e, "menuItem", item.id)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>

                                {item.imageUrl && (
                                  <img src={item.imageUrl} alt={item.name} className="h-20 rounded-lg object-cover" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      onClick={() => handleAddMenuSection("beverages")}
                      className="w-full py-3 border-2 border-dashed border-stone-700 hover:border-amber-500 rounded-lg text-stone-400 hover:text-amber-500 transition-colors"
                    >
                      + Add New Beverages Section
                    </button>
                  </div>
                )}

                {adminPanelTab === "todays-menu" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Today's Menu Section</h2>
                    
                    {state.menuSections.filter(s => s.type === "todays-menu").map((section) => (
                      <div key={section.id} className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-stone-100">Edit Section</h3>
                          <button
                            onClick={() => handleRemoveMenuSection(section.id)}
                            className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                          >
                            Remove Section
                          </button>
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Heading</label>
                          <input
                            type="text"
                            value={section.heading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "heading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Accent Heading</label>
                          <input
                            type="text"
                            value={section.accentHeading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "accentHeading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Description</label>
                          <textarea
                            value={section.description}
                            onChange={(e) => handleUpdateMenuSection(section.id, "description", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            rows={3}
                          />
                        </div>

                        <div className="pt-4 border-t border-stone-700">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="font-semibold text-stone-100">Menu Items</h4>
                            <button
                              onClick={() => handleAddMenuItem(section.id)}
                              className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors"
                            >
                              Add Item
                            </button>
                          </div>

                          <div className="space-y-4">
                            {section.items.map((item) => (
                              <div key={item.id} className="p-4 bg-stone-800 rounded-lg space-y-3">
                                <div className="flex items-center justify-between">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "name", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  />
                                  <button
                                    onClick={() => handleRemoveMenuItem(item.id)}
                                    className="ml-2 px-3 py-2 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                                  >
                                    Remove
                                  </button>
                                </div>

                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "description", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Description"
                                />

                                <input
                                  type="text"
                                  value={item.category}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "category", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Category (e.g., Signature, Classic)"
                                />

                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={item.imageUrl}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "imageUrl", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                    placeholder="Image URL"
                                  />
                                  <label className="px-3 py-2 bg-stone-600 hover:bg-stone-500 rounded-lg cursor-pointer text-xs transition-colors">
                                    Browse
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => handleImageUpload(e, "menuItem", item.id)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>

                                {item.imageUrl && (
                                  <img src={item.imageUrl} alt={item.name} className="h-20 rounded-lg object-cover" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      onClick={() => handleAddMenuSection("todays-menu")}
                      className="w-full py-3 border-2 border-dashed border-stone-700 hover:border-amber-500 rounded-lg text-stone-400 hover:text-amber-500 transition-colors"
                    >
                      + Add New Today's Menu Section
                    </button>
                  </div>
                )}

                {adminPanelTab === "desserts" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Desserts Section</h2>
                    
                    {state.menuSections.filter(s => s.type === "desserts").map((section) => (
                      <div key={section.id} className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-semibold text-stone-100">Edit Section</h3>
                          <button
                            onClick={() => handleRemoveMenuSection(section.id)}
                            className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                          >
                            Remove Section
                          </button>
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Heading</label>
                          <input
                            type="text"
                            value={section.heading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "heading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Accent Heading</label>
                          <input
                            type="text"
                            value={section.accentHeading}
                            onChange={(e) => handleUpdateMenuSection(section.id, "accentHeading", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Description</label>
                          <textarea
                            value={section.description}
                            onChange={(e) => handleUpdateMenuSection(section.id, "description", e.target.value)}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            rows={3}
                          />
                        </div>

                        <div className="pt-4 border-t border-stone-700">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="font-semibold text-stone-100">Menu Items</h4>
                            <button
                              onClick={() => handleAddMenuItem(section.id)}
                              className="px-4 py-2 text-sm bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors"
                            >
                              Add Item
                            </button>
                          </div>

                          <div className="space-y-4">
                            {section.items.map((item) => (
                              <div key={item.id} className="p-4 bg-stone-800 rounded-lg space-y-3">
                                <div className="flex items-center justify-between">
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "name", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  />
                                  <button
                                    onClick={() => handleRemoveMenuItem(item.id)}
                                    className="ml-2 px-3 py-2 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                                  >
                                    Remove
                                  </button>
                                </div>

                                <input
                                  type="text"
                                  value={item.description}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "description", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Description"
                                />

                                <input
                                  type="text"
                                  value={item.category}
                                  onChange={(e) => handleUpdateMenuItem(item.id, "category", e.target.value)}
                                  className="w-full px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                  placeholder="Category (e.g., Signature, Popular)"
                                />

                                <div className="flex items-center gap-2">
                                  <input
                                    type="text"
                                    value={item.imageUrl}
                                    onChange={(e) => handleUpdateMenuItem(item.id, "imageUrl", e.target.value)}
                                    className="flex-1 px-3 py-2 bg-stone-700 border border-stone-600 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100 text-sm"
                                    placeholder="Image URL"
                                  />
                                  <label className="px-3 py-2 bg-stone-600 hover:bg-stone-500 rounded-lg cursor-pointer text-xs transition-colors">
                                    Browse
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={(e) => handleImageUpload(e, "menuItem", item.id)}
                                      className="hidden"
                                    />
                                  </label>
                                </div>

                                {item.imageUrl && (
                                  <img src={item.imageUrl} alt={item.name} className="h-20 rounded-lg object-cover" />
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      onClick={() => handleAddMenuSection("desserts")}
                      className="w-full py-3 border-2 border-dashed border-stone-700 hover:border-amber-500 rounded-lg text-stone-400 hover:text-amber-500 transition-colors"
                    >
                      + Add New Desserts Section
                    </button>
                  </div>
                )}

                {adminPanelTab === "slots" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Time Slots</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <h3 className="text-lg font-semibold text-stone-100">Add New Time Slot</h3>
                      
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Date</label>
                          <input
                            type="date"
                            value={newSlotForm.date}
                            onChange={(e) => setNewSlotForm({ ...newSlotForm, date: e.target.value })}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Time</label>
                          <input
                            type="time"
                            value={newSlotForm.time}
                            onChange={(e) => setNewSlotForm({ ...newSlotForm, time: e.target.value })}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>

                        <div>
                          <label className="block text-sm text-stone-400 mb-2">Capacity</label>
                          <input
                            type="number"
                            value={newSlotForm.capacity}
                            onChange={(e) => setNewSlotForm({ ...newSlotForm, capacity: parseInt(e.target.value) || 0 })}
                            className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          />
                        </div>
                      </div>

                      <button
                        onClick={handleAddSlot}
                        className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors"
                      >
                        Add Time Slot
                      </button>
                    </div>

                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                      <h3 className="text-lg font-semibold text-stone-100 mb-4">Existing Time Slots</h3>
                      
                      {state.timeSlots.length === 0 ? (
                        <p className="text-stone-400 text-sm">No time slots available</p>
                      ) : (
                        <div className="space-y-3">
                          {state.timeSlots.map((slot) => {
                            const reservations = state.reservations.filter(r => r.slotId === slot.id && r.status !== "cancelled");
                            const isFull = reservations.length >= slot.capacity;
                            
                            return (
                              <div
                                key={slot.id}
                                className={cn(
                                  "p-4 rounded-lg border flex items-center justify-between",
                                  isFull ? "bg-red-900/20 border-red-500/30" : "bg-stone-800 border-stone-700"
                                )}
                              >
                                <div>
                                  <p className="font-medium text-stone-100">
                                    {new Date(slot.date).toLocaleDateString()} at {slot.time}
                                  </p>
                                  <p className="text-xs text-stone-400">
                                    {reservations.length}/{slot.capacity} slots booked
                                    {isFull && <span className="text-red-400 ml-2">• Full</span>}
                                  </p>
                                </div>
                                <button
                                  onClick={() => handleRemoveSlot(slot.id)}
                                  className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                                >
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {adminPanelTab === "reservations" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Reservations</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                      {state.reservations.length === 0 ? (
                        <p className="text-stone-400 text-sm">No reservations yet</p>
                      ) : (
                        <div className="space-y-3">
                          {state.reservations.map((reservation) => {
                            const slot = state.timeSlots.find(s => s.id === reservation.slotId);
                            
                            return (
                              <div
                                key={reservation.id}
                                className="p-4 bg-stone-800 rounded-lg border border-stone-700"
                              >
                                <div className="flex items-center justify-between">
                                  <div>
                                    <p className="font-medium text-stone-100">{reservation.name}</p>
                                    <p className="text-sm text-stone-400">{reservation.email} • {reservation.phone}</p>
                                    <p className="text-xs text-stone-500 mt-1">
                                      {slot ? `${new Date(slot.date).toLocaleDateString()} at ${slot.time}` : "Slot not found"}
                                      • {reservation.guests} guests
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={cn(
                                      "px-2 py-1 text-xs rounded",
                                      reservation.status === "confirmed" ? "bg-green-600/20 text-green-400" :
                                      reservation.status === "pending" ? "bg-amber-600/20 text-amber-400" :
                                      "bg-red-600/20 text-red-400"
                                    )}>
                                      {reservation.status}
                                    </span>
                                    {reservation.status !== "cancelled" && (
                                      <button
                                        onClick={() => handleCancelReservation(reservation.id)}
                                        className="px-3 py-1 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                                      >
                                        Cancel
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {adminPanelTab === "footer" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Footer Section</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Address</label>
                        <textarea
                          value={state.footer.address}
                          onChange={(e) => handleUpdateFooter("address", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                          rows={3}
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Phone</label>
                        <input
                          type="text"
                          value={state.footer.phone}
                          onChange={(e) => handleUpdateFooter("phone", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Email</label>
                        <input
                          type="email"
                          value={state.footer.email}
                          onChange={(e) => handleUpdateFooter("email", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Hours</label>
                        <input
                          type="text"
                          value={state.footer.hours}
                          onChange={(e) => handleUpdateFooter("hours", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Instagram</label>
                        <input
                          type="text"
                          value={state.footer.instagram}
                          onChange={(e) => handleUpdateFooter("instagram", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Facebook</label>
                        <input
                          type="text"
                          value={state.footer.facebook}
                          onChange={(e) => handleUpdateFooter("facebook", e.target.value)}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {adminPanelTab === "stats" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Stats Section</h2>
                    
                    <button
                      onClick={handleAddStat}
                      className="w-full py-3 border-2 border-dashed border-stone-700 hover:border-amber-500 rounded-lg text-stone-400 hover:text-amber-500 transition-colors"
                    >
                      + Add New Stat
                    </button>

                    <div className="space-y-4">
                      {state.stats.map((stat) => (
                        <div key={stat.id} className="p-4 bg-stone-900/50 backdrop-blur-sm rounded-2xl border border-amber-500/20 space-y-3">
                          <div className="flex items-center justify-between">
                            <input
                              type="text"
                              value={stat.label}
                              onChange={(e) => handleUpdateStat(stat.id, "label", e.target.value)}
                              className="flex-1 px-3 py-2 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            />
                            <button
                              onClick={() => handleRemoveStat(stat.id)}
                              className="ml-2 px-3 py-2 text-xs bg-red-600 hover:bg-red-700 rounded transition-colors"
                            >
                              Remove
                            </button>
                          </div>

                          <input
                            type="text"
                            value={stat.value}
                            onChange={(e) => handleUpdateStat(stat.id, "value", e.target.value)}
                            className="w-full px-3 py-2 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            placeholder="Value (e.g., 5+)"
                          />

                          <input
                            type="text"
                            value={stat.description}
                            onChange={(e) => handleUpdateStat(stat.id, "description", e.target.value)}
                            className="w-full px-3 py-2 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                            placeholder="Description"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {adminPanelTab === "users" && (
                  <div className="space-y-6">
                    <h2 className="text-2xl font-bold text-amber-500">Users</h2>
                    
                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <h3 className="text-lg font-semibold text-stone-100">Create New User</h3>
                      
                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Username</label>
                        <input
                          type="text"
                          value={newUserForm.username}
                          onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Password</label>
                        <input
                          type="password"
                          value={newUserForm.password}
                          onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Display Name</label>
                        <input
                          type="text"
                          value={newUserForm.displayName}
                          onChange={(e) => setNewUserForm({ ...newUserForm, displayName: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <button
                        onClick={handleCreateUser}
                        className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors"
                      >
                        Create User
                      </button>
                    </div>

                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 space-y-4">
                      <h3 className="text-lg font-semibold text-stone-100">Change Password</h3>
                      
                      <div>
                        <label className="block text-sm text-stone-400 mb-2">Current Password</label>
                        <input
                          type="password"
                          value={passwordChangeForm.current}
                          onChange={(e) => setPasswordChangeForm({ ...passwordChangeForm, current: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <div>
                        <label className="block text-sm text-stone-400 mb-2">New Password</label>
                        <input
                          type="password"
                          value={passwordChangeForm.new}
                          onChange={(e) => setPasswordChangeForm({ ...passwordChangeForm, new: e.target.value })}
                          className="w-full px-4 py-3 bg-stone-800 border border-stone-700 rounded-lg focus:outline-none focus:border-amber-500 text-stone-100"
                        />
                      </div>

                      <button
                        onClick={handleChangePassword}
                        className="w-full py-3 bg-amber-600 hover:bg-amber-700 rounded-lg font-semibold transition-colors"
                      >
                        Change Password
                      </button>
                    </div>

                    <div className="bg-stone-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20">
                      <h3 className="text-lg font-semibold text-stone-100 mb-4">Existing Users</h3>
                      
                      <div className="space-y-3">
                        {state.users.map((user) => (
                          <div
                            key={user.id}
                            className="p-4 bg-stone-800 rounded-lg border border-stone-700"
                          >
                            <p className="font-medium text-stone-100">{user.username}</p>
                            <p className="text-sm text-stone-400">{user.displayName || "No display name"}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Notice */}
        {notice && (
          <div className={cn(
            "fixed bottom-4 right-4 px-6 py-3 rounded-lg shadow-lg z-50 animate-fade-in",
            notice.tone === "success" ? "bg-green-600" :
            notice.tone === "error" ? "bg-red-600" : "bg-blue-600"
          )}>
            <p className="text-white font-medium">{notice.text}</p>
          </div>
        )}
      </div>
    );
  }

  // Main Website - Casa7 Style
  return (
    <div className="min-h-screen bg-white text-stone-900">
      {/* Custom Cursor - Only on site, only for menu items */}
      <div
        className={cn("custom-cursor", showCustomCursor && "active")}
        style={{
          left: cursorPosition.x,
          top: cursorPosition.y,
        }}
      />
      {activeHover && activeHover.imageUrl && hoverImagePosition && (
        <img
          src={activeHover.imageUrl}
          alt={activeHover.name}
          className={cn("hover-image-preview visible")}
          style={{
            left: hoverImagePosition.x,
            top: hoverImagePosition.y,
          }}
        />
      )}

      {/* Navbar - Clean White */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            <div className="flex-shrink-0">
              <h1 className="text-3xl font-bold text-stone-900 tracking-tight">Verde Hut</h1>
            </div>
            <div className="hidden md:block">
              <div className="ml-10 flex items-baseline space-x-8">
                <a href="#" className="text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors uppercase tracking-wider">Home</a>
                <a href="#story" className="text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors uppercase tracking-wider">Story</a>
                <a href="#menu" className="text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors uppercase tracking-wider">Menu</a>
                <a href="#book" className="px-6 py-3 bg-stone-900 text-white text-sm font-medium rounded-full hover:bg-stone-800 transition-colors uppercase tracking-wider">Book a Table</a>
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section - Casa7 Style */}
      <section className="relative h-screen flex items-center justify-center overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ 
            backgroundImage: `url(${state.hero.imageUrl})`,
            backgroundPosition: `${state.hero.bgPositionX || '50'}% ${state.hero.bgPositionY || '50'}%`
          }}
        />
        <div className="absolute inset-0 bg-black/40" />
        
        <div className="relative z-10 text-center px-4 max-w-5xl mx-auto">
          <div className="mb-6">
            <div className="flex items-center justify-center gap-4 mb-4">
              <div className="w-12 h-px bg-white/60" />
              <p className="text-white text-xs uppercase tracking-[0.3em]">Portugal Lounge & Cafe</p>
              <div className="w-12 h-px bg-white/60" />
            </div>
          </div>
          <h1 className="text-6xl md:text-8xl lg:text-9xl font-bold mb-4 text-white leading-none">
            {state.hero.heading.split(' ').slice(0, 2).join(' ')}
          </h1>
          <h2 className="text-5xl md:text-7xl lg:text-8xl font-light italic mb-8 text-amber-200/90 leading-none">
            {state.hero.heading.split(' ').slice(2).join(' ')}
          </h2>
          <p className="text-lg md:text-xl text-white/90 mb-10 max-w-2xl mx-auto font-light">
            {state.hero.description}
          </p>
          <a
            href="#menu"
            className="inline-block px-10 py-4 bg-white text-stone-900 rounded-full font-semibold text-sm uppercase tracking-wider hover:bg-amber-100 transition-all transform hover:scale-105 shadow-lg"
          >
            {state.hero.ctaText}
          </a>
          
          {/* Scroll Indicator */}
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 animate-bounce">
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <span className="text-white text-xs font-medium">SCROLL</span>
            </div>
          </div>
        </div>
      </section>

      {/* Story Section - Casa7 Style */}
      <section id="story" className="py-32 px-4 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div>
              <p className="text-amber-600 text-xs uppercase tracking-[0.2em] mb-6 font-semibold">The Casa7 Experience</p>
              <h2 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
                {state.story.heading.split(' ').slice(0, 3).join(' ')}
              </h2>
              <h3 className="text-4xl md:text-5xl font-light italic mb-8 text-amber-600/80 leading-tight">
                {state.story.heading.split(' ').slice(3).join(' ')}
              </h3>
              <p className="text-stone-600 text-lg leading-relaxed mb-10 font-light">
                {state.story.description}
              </p>
              
              <div className="flex gap-12 pt-8 border-t border-stone-200">
                {state.stats.map((stat) => (
                  <div key={stat.id}>
                    <p className="text-4xl md:text-5xl font-light text-stone-900">{stat.value}</p>
                    <p className="text-xs text-stone-500 mt-2 uppercase tracking-wider">{stat.description}</p>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="relative space-y-6">
              <img
                src={state.story.imageUrl}
                alt={state.story.heading}
                className="rounded-2xl w-full h-[600px] object-cover shadow-xl"
              />
              <div className="absolute -bottom-6 -left-6 w-24 h-24 bg-amber-100 rounded-full -z-10" />
              <div className="absolute -top-6 -right-6 w-32 h-32 bg-stone-100 rounded-full -z-10" />
            </div>
          </div>
        </div>
      </section>

      {/* Menu Section - Casa7 Style */}
      <section id="menu" className="py-32 px-4 bg-white">
        <div className="max-w-7xl mx-auto">
          {/* Section Header */}
          <div className="text-center mb-20">
            <p className="text-amber-600 text-xs uppercase tracking-[0.2em] mb-4 font-semibold">Our Menu</p>
            <h2 className="text-6xl md:text-7xl font-bold mb-4">Signature</h2>
            <h3 className="text-5xl md:text-6xl font-light italic text-amber-600/80 mb-6">Dishes</h3>
            <p className="text-stone-500 max-w-md mx-auto font-light">Carefully crafted plates celebrating the rich flavours of the region and beyond.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-16">
            {/* Beverages */}
            {state.menuSections.filter(s => s.type === "beverages").map((section) => (
              <div key={section.id} className="space-y-2">
                <div className="mb-12">
                  <p className="text-amber-600 text-xs uppercase tracking-[0.2em] mb-3 font-semibold">Beverages</p>
                  <h3 className="text-5xl md:text-6xl font-bold mb-2">{section.heading}</h3>
                  <p className="text-4xl md:text-5xl font-light italic text-amber-600/80 mb-4">{section.accentHeading}</p>
                  <p className="text-stone-500 font-light">{section.description}</p>
                  <div className="w-16 h-px bg-amber-600/30 mt-6" />
                </div>
                
                <div className="space-y-0">
                  {section.items.map((item, index) => (
                    <div
                      key={item.id}
                      className={cn(
                        "group relative py-8 border-b border-stone-100 menu-item-hover",
                        index % 2 === 0 ? "bg-white" : "bg-stone-50"
                      )}
                      onMouseEnter={() => {
                        setActiveHover(item);
                        setShowCustomCursor(true);
                      }}
                      onMouseLeave={() => {
                        setActiveHover(null);
                        setShowCustomCursor(false);
                      }}
                      onMouseMove={(e) => {
                        setCursorPosition({ x: e.clientX, y: e.clientY });
                        setHoverImagePosition({ 
                          x: e.clientX + 20, 
                          y: e.clientY - 100 
                        });
                      }}
                    >
                      <div className="flex items-center justify-between max-w-4xl">
                        <div className="flex items-center gap-6">
                          <span className="text-xs text-stone-300 font-medium w-8">{String(index + 1).padStart(2, '0')}</span>
                          <div>
                            <h4 className="text-3xl md:text-4xl font-bold text-stone-900 mb-1">{item.name}</h4>
                            <p className="text-sm text-stone-500 font-light">{item.description}</p>
                          </div>
                        </div>
                        {item.category && (
                          <span className="px-4 py-2 text-xs font-semibold bg-amber-600/10 text-amber-700 rounded-full uppercase tracking-wider">
                            {item.category}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Desserts */}
            {state.menuSections.filter(s => s.type === "desserts").map((section) => (
              <div key={section.id} className="space-y-2">
                <div className="mb-12">
                  <p className="text-amber-600 text-xs uppercase tracking-[0.2em] mb-3 font-semibold">Sweet Endings</p>
                  <h3 className="text-5xl md:text-6xl font-bold mb-2">{section.heading}</h3>
                  <p className="text-4xl md:text-5xl font-light italic text-amber-600/80 mb-4">{section.accentHeading}</p>
                  <p className="text-stone-500 font-light">{section.description}</p>
                  <div className="w-16 h-px bg-amber-600/30 mt-6" />
                </div>
                
                <div className="space-y-0">
                  {section.items.map((item, index) => (
                    <div
                      key={item.id}
                      className={cn(
                        "group relative py-8 border-b border-stone-100 menu-item-hover",
                        index % 2 === 0 ? "bg-white" : "bg-stone-50"
                      )}
                      onMouseEnter={() => {
                        setActiveHover(item);
                        setShowCustomCursor(true);
                      }}
                      onMouseLeave={() => {
                        setActiveHover(null);
                        setShowCustomCursor(false);
                      }}
                      onMouseMove={(e) => {
                        setCursorPosition({ x: e.clientX, y: e.clientY });
                        setHoverImagePosition({ 
                          x: e.clientX + 20, 
                          y: e.clientY - 100 
                        });
                      }}
                    >
                      <div className="flex items-center justify-between max-w-4xl">
                        <div className="flex items-center gap-6">
                          <span className="text-xs text-stone-300 font-medium w-8">{String(index + 1).padStart(2, '0')}</span>
                          <div>
                            <h4 className="text-3xl md:text-4xl font-bold text-stone-900 mb-1">{item.name}</h4>
                            <p className="text-sm text-stone-500 font-light">{item.description}</p>
                          </div>
                        </div>
                        {item.category && (
                          <span className="px-4 py-2 text-xs font-semibold bg-amber-600/10 text-amber-700 rounded-full uppercase tracking-wider">
                            {item.category}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Book a Table Section - Casa7 Style */}
      <section id="book" className="py-32 px-4 bg-stone-50">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-amber-600 text-xs uppercase tracking-[0.2em] mb-4 font-semibold">Reservations</p>
            <h2 className="text-5xl md:text-6xl font-bold mb-6">Where Should We Wander?</h2>
            <p className="text-stone-500 text-lg font-light">Reserve your spot at Verde Hut</p>
          </div>

          <form onSubmit={handleReservationSubmit} className="bg-white rounded-2xl p-10 shadow-xl space-y-8 border border-stone-100">
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-2">Name</label>
                <input
                  type="text"
                  value={reservationForm.name}
                  onChange={(e) => setReservationForm({ ...reservationForm, name: e.target.value })}
                  className="w-full px-4 py-4 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 font-light"
                  placeholder="Your name"
                  required
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-2">Email</label>
                <input
                  type="email"
                  value={reservationForm.email}
                  onChange={(e) => setReservationForm({ ...reservationForm, email: e.target.value })}
                  className="w-full px-4 py-4 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 font-light"
                  placeholder="your@email.com"
                  required
                />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-2">Phone</label>
                <input
                  type="tel"
                  value={reservationForm.phone}
                  onChange={(e) => setReservationForm({ ...reservationForm, phone: e.target.value })}
                  className="w-full px-4 py-4 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 font-light"
                  placeholder="+971 XX XXX XXXX"
                  required
                />
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider text-stone-500 mb-2">Time Slot</label>
                <select
                  value={reservationForm.slotId}
                  onChange={(e) => setReservationForm({ ...reservationForm, slotId: e.target.value })}
                  className="w-full px-4 py-4 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 font-light"
                  required
                >
                  <option value="">Select a time slot</option>
                  {availableSlots.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {new Date(slot.date).toLocaleDateString()} at {slot.time}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider text-stone-500 mb-2">Guests</label>
              <input
                type="number"
                value={reservationForm.guests}
                onChange={(e) => setReservationForm({ ...reservationForm, guests: parseInt(e.target.value) || 2 })}
                className="w-full px-4 py-4 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:border-amber-600 text-stone-900 font-light"
                min="1"
                max="20"
              />
            </div>

            <button
              type="submit"
              className="w-full py-5 bg-stone-900 hover:bg-stone-800 text-white rounded-lg font-semibold text-sm uppercase tracking-wider transition-all transform hover:scale-[1.02]"
            >
              Reserve Table
            </button>
          </form>
        </div>
      </section>

      {/* Footer - Casa7 Style */}
      <footer className="py-20 px-4 bg-white border-t border-stone-200">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-3 gap-16">
            <div>
              <h3 className="text-3xl font-bold text-stone-900 mb-6">Verde Hut</h3>
              <p className="text-stone-600 mb-8 font-light leading-relaxed">
                {state.footer.address}
              </p>
              <div className="flex gap-6">
                {state.footer.instagram && (
                  <a href={state.footer.instagram} className="text-stone-500 hover:text-amber-600 transition-colors text-sm uppercase tracking-wider">
                    Instagram
                  </a>
                )}
                {state.footer.facebook && (
                  <a href={state.footer.facebook} className="text-stone-500 hover:text-amber-600 transition-colors text-sm uppercase tracking-wider">
                    Facebook
                  </a>
                )}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-400 mb-6">Find Us</h4>
              <p className="text-stone-600 mb-4 font-light">{state.footer.phone}</p>
              <p className="text-stone-600 mb-4 font-light">{state.footer.email}</p>
              <p className="text-stone-600 font-light">{state.footer.hours}</p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-stone-400 mb-6">Navigate</h4>
              <div className="space-y-3">
                <a href="#" className="block text-stone-600 hover:text-amber-600 transition-colors font-light">Home</a>
                <a href="#story" className="block text-stone-600 hover:text-amber-600 transition-colors font-light">Story</a>
                <a href="#menu" className="block text-stone-600 hover:text-amber-600 transition-colors font-light">Menu</a>
                <a href="#book" className="block text-stone-600 hover:text-amber-600 transition-colors font-light">Book a Table</a>
              </div>
            </div>
          </div>

          <div className="mt-16 pt-8 border-t border-stone-200 text-center">
            <p className="text-stone-400 text-sm font-light">&copy; {new Date().getFullYear()} Verde Hut. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
