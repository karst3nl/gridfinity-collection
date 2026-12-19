import { useEffect, useState, type ReactNode } from "react";
import type { RouteState } from "../hooks/useHashRoute";
import { Icon } from "./Icon";

interface LayoutProps {
  route: RouteState;
  stats: {
    total: number;
    typeCounts: Record<string, number>;
    favoritesCount: number;
  };
  theme: "light" | "dark";
  onToggleTheme: () => void;
  gridUnitMm: number;
  gridUnits: number[];
  onSelectGridUnit: (unit: number) => void;
  onToggleGridUnit: () => void;
  online: boolean;
  children: ReactNode;
}

type NavIcon = "dashboard" | "grid" | "bin" | "baseplate" | "insert" | "accessory" | "heart" | "info" | "upload";

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: NavIcon;
  type?: string;
  count?: number;
}

function isActive(item: NavItem, route: RouteState): boolean {
  if (item.key === "dashboard") return route.path === "/";
  if (item.key === "favorites") return route.path === "/favorites";
  if (item.key === "about") return route.path === "/about";
  if (item.key === "import") return route.path === "/import";
  if (item.type === undefined) {
    return route.path === "/models" && !route.params.get("type");
  }
  return route.path === "/models" && route.params.get("type") === item.type;
}

function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      className="brand-mark"
      aria-hidden="true"
    >
      <rect x="1" y="1" width="38" height="38" rx="10" className="brand-mark__bg" />
      <rect x="8" y="8" width="10" height="10" rx="2.6" className="brand-mark__cell" />
      <rect x="22" y="8" width="10" height="10" rx="2.6" className="brand-mark__cell brand-mark__cell--accent" />
      <rect x="8" y="22" width="10" height="10" rx="2.6" className="brand-mark__cell" />
      <rect x="22" y="22" width="10" height="10" rx="2.6" className="brand-mark__cell brand-mark__cell--soft" />
    </svg>
  );
}

export function Layout({
  route,
  stats,
  theme,
  onToggleTheme,
  gridUnitMm,
  gridUnits,
  onSelectGridUnit,
  onToggleGridUnit,
  online,
  children,
}: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const lowerUnit = gridUnits.includes(42) ? 42 : gridUnits[0] ?? 42;
  const upperUnit = gridUnits.includes(50) ? 50 : gridUnits[gridUnits.length - 1] ?? 50;
  const toggleChecked = gridUnitMm === upperUnit;

  useEffect(() => {
    setDrawerOpen(false);
  }, [route.path, route.params.toString()]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const navItems: NavItem[] = [
    { key: "dashboard", label: "Dashboard", href: "#/", icon: "dashboard" },
    { key: "models", label: "All Models", href: "#/models", icon: "grid", count: stats.total },
    { key: "bins", label: "Bins", href: "#/models?type=bin", icon: "bin", type: "bin", count: stats.typeCounts.bin ?? 0 },
    { key: "baseplates", label: "Baseplates", href: "#/models?type=baseplate", icon: "baseplate", type: "baseplate", count: stats.typeCounts.baseplate ?? 0 },
    { key: "inserts", label: "Inserts", href: "#/models?type=insert", icon: "insert", type: "insert", count: stats.typeCounts.insert ?? 0 },
    { key: "accessories", label: "Accessories", href: "#/models?type=accessory", icon: "accessory", type: "accessory", count: stats.typeCounts.accessory ?? 0 },
    { key: "favorites", label: "Favorites", href: "#/favorites", icon: "heart", count: stats.favoritesCount },
    { key: "import", label: "Add Model", href: "#/import", icon: "upload" },
    { key: "about", label: "About", href: "#/about", icon: "info" },
  ];

  const mobileMoreActive = ["/about", "/import"].includes(route.path) || (
    route.path === "/models" &&
    ["baseplate", "insert", "accessory"].includes(route.params.get("type") ?? "")
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="grid-switch-bar" data-testid="grid-switch-bar" data-grid-unit={gridUnitMm}>
        <div className="grid-switch" role="group" aria-label="Grid size selector">
          <button
            type="button"
            className={`grid-switch__label${gridUnitMm === lowerUnit ? " grid-switch__label--active" : ""}`}
            onClick={() => onSelectGridUnit(lowerUnit)}
            aria-pressed={gridUnitMm === lowerUnit}
          >
            {lowerUnit} mm Grid
          </button>
          <label className="ios-toggle" title={`Switch between ${lowerUnit} mm and ${upperUnit} mm grid`}>
            <input
              type="checkbox"
              role="switch"
              data-testid="grid-unit-toggle"
              aria-label={`Grid size: switch between ${lowerUnit} mm and ${upperUnit} mm`}
              checked={toggleChecked}
              onChange={onToggleGridUnit}
            />
            <span className="ios-toggle__track" aria-hidden="true">
              <span className="ios-toggle__thumb" />
            </span>
          </label>
          <button
            type="button"
            className={`grid-switch__label${gridUnitMm === upperUnit ? " grid-switch__label--active" : ""}`}
            onClick={() => onSelectGridUnit(upperUnit)}
            aria-pressed={gridUnitMm === upperUnit}
          >
            {upperUnit} mm Grid
          </button>
        </div>
      </header>

      <aside className="sidebar" aria-label="Primary navigation">
        <a className="sidebar__brand" href="#/" aria-label="Gridfinity Collection dashboard">
          <BrandMark size={38} />
          <span className="sidebar__brand-text">
            <strong>Gridfinity</strong>
            <span>Collection Database</span>
          </span>
        </a>

        <nav className="sidebar__nav" aria-label="Main">
          <span className="nav-section-label">Browse</span>
          {navItems.slice(0, 6).map((item) => (
            <a
              key={item.key}
              href={item.href}
              className={`sidebar-link${isActive(item, route) ? " sidebar-link--active" : ""}`}
              aria-current={isActive(item, route) ? "page" : undefined}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {typeof item.count === "number" && <span className="nav-count">{item.count}</span>}
            </a>
          ))}
          <span className="nav-section-label nav-section-label--second">Personal</span>
          {navItems.slice(6).map((item) => (
            <a
              key={item.key}
              href={item.href}
              className={`sidebar-link${isActive(item, route) ? " sidebar-link--active" : ""}`}
              aria-current={isActive(item, route) ? "page" : undefined}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {typeof item.count === "number" && <span className="nav-count">{item.count}</span>}
            </a>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className={`status-pill ${online ? "status-pill--online" : "status-pill--offline"}`}>
            <Icon name={online ? "wifi" : "cloud-off"} size={15} />
            <span>{online ? "Online" : "Offline"}</span>
          </div>
          <button
            type="button"
            className="theme-toggle theme-toggle--sidebar"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
          </button>
          <p className="sidebar__note">Favorites are stored locally on this device.</p>
        </div>
      </aside>

      <header className="mobile-header">
        <a className="mobile-header__brand" href="#/" aria-label="Gridfinity Collection dashboard">
          <BrandMark size={30} />
          <span>Gridfinity</span>
        </a>
        <div className="mobile-header__actions">
          <span
            className={`mobile-status-dot ${online ? "mobile-status-dot--online" : "mobile-status-dot--offline"}`}
            title={online ? "Online" : "Offline"}
            aria-label={online ? "Online" : "Offline"}
          >
            <Icon name={online ? "wifi" : "cloud-off"} size={15} />
          </span>
          <a className="icon-button" href="#/models" aria-label="Search models">
            <Icon name="search" size={19} />
          </a>
          <button
            type="button"
            className="icon-button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
          </button>
        </div>
      </header>

      <main id="main-content" className="main-content" tabIndex={-1}>
        {children}
      </main>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        <a href="#/" className={`bottom-nav__item${route.path === "/" ? " bottom-nav__item--active" : ""}`}>
          <Icon name="dashboard" size={21} />
          <span>Home</span>
        </a>
        <a
          href="#/models"
          className={`bottom-nav__item${route.path === "/models" && !route.params.get("type") ? " bottom-nav__item--active" : ""}`}
        >
          <Icon name="grid" size={21} />
          <span>Models</span>
        </a>
        <a
          href="#/models?type=bin"
          className={`bottom-nav__item${route.path === "/models" && route.params.get("type") === "bin" ? " bottom-nav__item--active" : ""}`}
        >
          <Icon name="bin" size={21} />
          <span>Bins</span>
        </a>
        <a href="#/favorites" className={`bottom-nav__item${route.path === "/favorites" ? " bottom-nav__item--active" : ""}`}>
          <span className="bottom-nav__icon-wrap">
            <Icon name="heart" size={21} filled={route.path === "/favorites"} />
            {stats.favoritesCount > 0 && <span className="bottom-nav__badge">{stats.favoritesCount}</span>}
          </span>
          <span>Favorites</span>
        </a>
        <button
          type="button"
          className={`bottom-nav__item${drawerOpen || mobileMoreActive ? " bottom-nav__item--active" : ""}`}
          onClick={() => setDrawerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
        >
          <Icon name="menu" size={21} />
          <span>More</span>
        </button>
      </nav>

      {drawerOpen && (
        <div className="drawer-overlay" role="presentation" onClick={() => setDrawerOpen(false)}>
          <div
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="drawer__header">
              <span className="drawer__title">Menu</span>
              <button
                type="button"
                className="icon-button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <nav className="drawer__nav" aria-label="Full navigation">
              {navItems.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  className={`drawer-link${isActive(item, route) ? " drawer-link--active" : ""}`}
                  aria-current={isActive(item, route) ? "page" : undefined}
                  onClick={() => setDrawerOpen(false)}
                >
                  <Icon name={item.icon} size={20} />
                  <span>{item.label}</span>
                  {typeof item.count === "number" && <span className="nav-count">{item.count}</span>}
                </a>
              ))}
            </nav>
            <div className="drawer__footer">
              <div className={`status-pill ${online ? "status-pill--online" : "status-pill--offline"}`}>
                <Icon name={online ? "wifi" : "cloud-off"} size={15} />
                <span>{online ? "Online" : "Offline mode"}</span>
              </div>
              <p>Favorites are saved locally on this device and are not synced.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
