import MyRoutes from "./routing/Routes";
import authContext from "./store/store";
import { useState, useEffect, useRef } from "react";
import { Provider } from "react-redux";
import { ReduxStore } from "./store/redux/ReduxStore";
import { jwtDecode } from "jwt-decode";
import axios from "axios";
import { CmsProvider } from "./store/CmsContext";
import { ReactLenis } from 'lenis/react';
import ScrollToTop from "./components/ScrollToTop";

const API_URL = import.meta.env.VITE_API_URL;

function getValidStoredToken() {
  const raw = localStorage.getItem("token");
  if (!raw) return null;
  try {
    const decoded = jwtDecode(raw);
    if ((decoded?.exp && decoded.exp * 1000 <= Date.now()) || !decoded?.email) {
      localStorage.removeItem("token");
      return null;
    }
    return raw;
  } catch {
    localStorage.removeItem("token");
    return null;
  }
}

function App() {
  const [token, setToken] = useState(() => getValidStoredToken());
  const [role, setRole] = useState(null);
  const lenisRef = useRef();

  useEffect(() => {
    const trackSystemVisit = async () => {
      if (window.location.pathname.startsWith("/admin")) return;
      if (sessionStorage.getItem("bloom_visit_tracked")) return;
      try {
        let visitorKey = localStorage.getItem("bloom_visitor_key");
        if (!visitorKey) {
          visitorKey =
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
          localStorage.setItem("bloom_visitor_key", visitorKey);
        }
        sessionStorage.setItem("bloom_visit_tracked", "1");
        await axios.post(`${API_URL}/api/visits/track`, {
          visitorKey,
          entryPath: window.location.pathname,
        });
      } catch {
        // Silencioso para no afectar la navegación del visitante
      }
    };
    trackSystemVisit();
  }, []);

  useEffect(() => {
    const fetchRole = async () => {
      if (token) {
        try {
          const decoded = jwtDecode(token);
          if ((decoded?.exp && decoded.exp * 1000 <= Date.now()) || !decoded?.email) {
            localStorage.removeItem("token");
            setToken(null);
            setRole(null);
            return;
          }
          const response = await axios.get(`${API_URL}/role/${decoded.email}`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          setRole(response.data || 'user');
        } catch (error) {
          console.error("Error fetching role:", error);
          setRole('user');
          if (error.response && error.response.status === 401) {
            setToken(null);
            localStorage.removeItem("token");
          }
        }
      } else {
        setRole(null);
      }
    };
    fetchRole();
  }, [token]);

  return (
    <ReactLenis 
      root 
      ref={lenisRef} 
      options={{ 
        lerp: 0.1, 
        duration: 1.5, 
        smoothWheel: true, 
        wheelMultiplier: 1, 
        touchMultiplier: 2 
      }}
    >
      <authContext.Provider value={{ token, setToken, role, setRole }}>
        <Provider store={ReduxStore}>
          <CmsProvider>
            <div style={{ zoom: '80%' }} className="w-full min-h-screen">
              <ScrollToTop />
              <MyRoutes />
            </div>
          </CmsProvider>
        </Provider>
      </authContext.Provider>
    </ReactLenis>
  );
}

export default App;
