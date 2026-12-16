import { useContext, useEffect, useRef, useState } from "react";
import { GoogleLogin } from "@react-oauth/google";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { FiActivity } from "react-icons/fi";
import authContext from "../store/store";

const API_URL = import.meta.env.VITE_API_URL;
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function GoogleAuthButton({ mode = "signin", redirectTo = "/" }) {
  const authCtx = useContext(authContext);
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const [buttonWidth, setButtonWidth] = useState(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const updateWidth = () => {
      if (!containerRef.current) return;
      const available = Math.floor(containerRef.current.offsetWidth);
      if (available > 0) {
        setButtonWidth(Math.max(200, Math.min(available, 360)));
      }
    };

    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return null;
  }

  const handleSuccess = async (credentialResponse) => {
    const credential = credentialResponse?.credential;
    if (!credential) {
      setErrorMsg("No se recibió credencial de Google. Intentá nuevamente.");
      return;
    }

    setErrorMsg("");
    setIsLoading(true);
    try {
      const response = await axios.post(`${API_URL}/google`, { credential });
      if (response.data?.token) {
        localStorage.setItem("token", response.data.token);
        authCtx.setToken(response.data.token);
        navigate(redirectTo || "/");
      } else {
        setErrorMsg("Respuesta inválida del servidor al autenticar con Google.");
      }
    } catch (error) {
      const serverMessage =
        error.response?.data?.message ||
        (typeof error.response?.data === "string" ? error.response.data : null);
      setErrorMsg(
        serverMessage || "No se pudo autenticar con Google. Intentá nuevamente."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleError = () => {
    setErrorMsg("Error al conectar con Google. Intentá nuevamente.");
  };

  return (
    <div className="w-full">
      <div className="relative my-6 flex items-center">
        <div className="flex-grow border-t border-[#f0dff3]" />
        <span className="mx-3 flex-shrink text-xs font-semibold uppercase tracking-wider text-gray-400">
          o continuá con
        </span>
        <div className="flex-grow border-t border-[#f0dff3]" />
      </div>

      <div
        ref={containerRef}
        className="w-full flex flex-col items-center justify-center"
      >
        {isLoading ? (
          <div className="w-full flex items-center justify-center gap-3 py-3.5 px-4 bg-[#f8f3f6] border border-[#f0dff3] rounded-2xl text-xs font-bold uppercase tracking-wider text-[#9b59b6]">
            <div className="w-4 h-4 border-2 border-[#9b59b6] border-t-transparent animate-spin rounded-full" />
            Conectando con Google...
          </div>
        ) : (
          <div className="w-full flex justify-center overflow-hidden">
            <GoogleLogin
              onSuccess={handleSuccess}
              onError={handleError}
              text={mode === "signup" ? "signup_with" : "signin_with"}
              shape="pill"
              size="large"
              theme="outline"
              width={buttonWidth}
              useOneTap={false}
            />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="mt-4 bg-red-50 border border-red-100 p-3.5 flex items-center justify-center gap-2.5 rounded-2xl">
          <FiActivity className="text-red-500 flex-shrink-0" />
          <p className="text-xs text-red-600 font-bold tracking-wide text-left">
            {errorMsg}
          </p>
        </div>
      )}
    </div>
  );
}

export default GoogleAuthButton;
