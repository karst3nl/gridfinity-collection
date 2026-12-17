import { useCallback, useEffect, useState } from "react";
import { buildHash, parseHash } from "../lib/url";

export interface RouteState {
  path: string;
  params: URLSearchParams;
}

const ROUTE_EVENT = "gf-routechange";

function readRoute(): RouteState {
  if (typeof window === "undefined") {
    return { path: "/", params: new URLSearchParams() };
  }
  return parseHash(window.location.hash);
}

export function useHashRoute() {
  const [route, setRoute] = useState<RouteState>(() => readRoute());

  useEffect(() => {
    const update = () => setRoute(readRoute());
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    window.addEventListener(ROUTE_EVENT, update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
      window.removeEventListener(ROUTE_EVENT, update);
    };
  }, []);

  const navigate = useCallback((path: string, options?: { replace?: boolean; params?: URLSearchParams }) => {
    const nextHash = buildHash(path, options?.params);
    if (options?.replace) {
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
      window.dispatchEvent(new Event(ROUTE_EVENT));
    } else if (window.location.hash === nextHash) {
      window.dispatchEvent(new Event(ROUTE_EVENT));
    } else {
      window.location.hash = nextHash;
    }
  }, []);

  return { route, navigate };
}
