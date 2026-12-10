<<<<<<< HEAD
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PencilSquareIcon, VideoCameraIcon, XMarkIcon, CheckIcon } from "@heroicons/react/24/outline";

// =================================================================
// CONFIGURACIÓN ESTILOS LUPETRUCCELLI
// =================================================================
const STYLES = {
  title: "font-['Montserrat'] font-light uppercase tracking-widest text-[#333333]",
  accent: "font-['Inter'] text-[#cba394] text-xl md:text-2xl",
  body: "font-sans font-light text-[13px] md:text-[14px] text-[#333333]",
};
=======
import React, { useRef } from "react";
import { NavLink } from "react-router-dom";
import {
  CpuChipIcon,
  ShieldCheckIcon,
  MicrophoneIcon,
  GlobeAltIcon,
  ChatBubbleBottomCenterTextIcon
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import EditableText from "../../components/EditableText/EditableText.jsx";
>>>>>>> 82fb47b (modification in course 1slklñ111)

// Helper para convertir cualquier link de YouTube (watch, short, embed) a URL embed válida
const getYouTubeEmbedUrl = (url) => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11
    ? `https://www.youtube.com/embed/${match[2]}`
    : url;
};

const About = () => {
<<<<<<< HEAD
  const [videoUrl, setVideoUrl] = useState(() => {
    return localStorage.getItem("lupetruccelli_about_video_url") || "";
  });
  const [isEditing, setIsEditing] = useState(false);
  const [inputUrl, setInputUrl] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    const role = localStorage.getItem("role");
    const userStr = localStorage.getItem("user");
    let isUserAdmin = role === "admin";
    if (!isUserAdmin && userStr) {
      try {
        const u = JSON.parse(userStr);
        if (u.role === "admin") isUserAdmin = true;
      } catch (e) {}
    }
    // Permite al admin editar si tiene rol admin o token activo
    setIsAdmin(isUserAdmin || !!localStorage.getItem("token"));
  }, []);

  const handleSaveVideoUrl = (e) => {
    e.preventDefault();
    const cleanUrl = inputUrl.trim();
    setVideoUrl(cleanUrl);
    localStorage.setItem("lupetruccelli_about_video_url", cleanUrl);
    setIsEditing(false);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const embedUrl = getYouTubeEmbedUrl(videoUrl);

  return (
    <section className="relative py-32 bg-[#ffffff] overflow-hidden">
      <div className="relative max-w-7xl mx-auto px-6 lg:px-12">
        {/* Encabezado LuPetruccelli */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center mb-16"
        >
          <span className={STYLES.accent + " mb-6 block"}>
            Nuestra filosofía
          </span>
          <h2 className={STYLES.title + " text-3xl md:text-5xl mb-8 leading-relaxed"}>
            LuPetruccelli
          </h2>
          <p className={STYLES.body + " max-w-2xl mx-auto leading-loose opacity-80"}>
            Liderando la vanguardia en Santa Fe: Calidad certificada,
            innovación constante y un respaldo técnico de excelencia para tus dispositivos.
          </p>
=======
  const containerRef = useRef(null);

  const features = [
    {
      id: "01",
      title: "State-of-the-Art AI",
      description: "Powered by advanced NLP models like OpenAI's GPT and Whisper for perfect transcription and human-like interactions.",
      icon: <CpuChipIcon className="h-9 w-9 text-primary" strokeWidth={1.5} />,
    },
    {
      id: "02",
      title: "Real-Time Feedback",
      description: "Instantly identify grammatical errors and receive vocabulary suggestions to improve your fluency on the spot.",
      icon: <ChatBubbleBottomCenterTextIcon className="h-9 w-9 text-secondary" strokeWidth={1.5} />,
    },
    {
      id: "03",
      title: "Zero Judgment",
      description: "Practice at your own pace without the pressure or anxiety of speaking to a real person. Make mistakes and learn.",
      icon: <ShieldCheckIcon className="h-9 w-9 text-tertiary" strokeWidth={1.5} />,
    },
    {
      id: "04",
      title: "Global Contexts",
      description: "From checking in at a Tokyo hotel to leading a business meeting in New York. Scenarios for every situation.",
      icon: <GlobeAltIcon className="h-9 w-9 text-primary" strokeWidth={1.5} />,
    },
  ];

  return (
    <section ref={containerRef} className="relative min-h-screen pt-32 pb-24 bg-[#151023] text-on-surface overflow-hidden font-sans">
      {/* Ambient decorative glows */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-24 left-1/4 w-[520px] h-[380px] bg-bloom-800/45 blur-[120px] rounded-full blob-wander-a"></div>
        <div className="absolute top-64 right-10 w-[440px] h-[360px] bg-primary-container/30 blur-[110px] rounded-full blob-wander-b"></div>
        <div className="absolute bottom-20 left-10 w-[480px] h-[360px] bg-bloom-700/35 blur-[130px] rounded-full blob-wander-c"></div>
        <div className="absolute top-1/2 left-1/2 w-[360px] h-[320px] bg-bloom-900/60 blur-[100px] rounded-full blob-wander-d"></div>
      </div>
>>>>>>> 82fb47b (modification in course 1slklñ111)

      <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12">
        {/* Encabezado */}
        <motion.div
          className="text-center mb-20"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: "easeOut" }}
        >
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-container-high/70 backdrop-blur-md shadow-sm mb-6 border border-white/5">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
            <span className="text-[11px] font-bold text-secondary tracking-widest uppercase">
              <EditableText textKey="about_badge" defaultText="OUR PHILOSOPHY" section="ABOUT" />
            </span>
          </div>
          <h2 className="text-4xl md:text-6xl font-extrabold mb-6 leading-tight tracking-tight text-on-surface">
            <EditableText textKey="about_title" defaultText="Redefining <span class='text-[#b273c2]'>Language</span> Learning" section="ABOUT" />
          </h2>
          <p className="text-on-surface-variant max-w-2xl mx-auto leading-relaxed text-base md:text-lg font-normal">
            <EditableText textKey="about_subtitle" defaultText="We believe that conversation is the key to fluency. AI Speaking Practice was created to provide a natural, accessible, and highly effective environment for mastering English anywhere, anytime." section="ABOUT" />
          </p>
        </motion.div>

<<<<<<< HEAD
        {/* SECCIÓN DE VIDEO HORIZONTAL - HISTORIA DE LA EMPRESA */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="max-w-5xl mx-auto mb-20 relative"
        >
          {/* Cabecera del Video */}
          <div className="flex items-center justify-between mb-6 px-2">
            <div>
              <span className="text-[#cba394] text-xs font-['Montserrat'] tracking-[0.2em] uppercase font-light">
                Nuestra Historia
              </span>
              <h3 className="text-[#333333] text-lg font-['Montserrat'] font-light uppercase tracking-wider mt-1">
                Conocé la trayectoria de LuPetruccelli
=======
        {/* Tarjetas */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {features.map((feature, index) => (
            <motion.div
              key={feature.id}
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.8, delay: index * 0.15, ease: "easeOut" }}
              className="relative bg-surface-container-low hover:bg-surface-container p-8 rounded-2xl shadow-md border border-white/5 hover:border-primary/30 flex flex-col items-center text-center group transition-all duration-300 hover:-translate-y-1.5"
            >
              {/* ID Sutil */}
              <span className="absolute top-5 right-6 font-extrabold text-white text-4xl drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] group-hover:text-primary transition-colors">
                {feature.id}
              </span>

              {/* Ícono */}
              <div className="mb-6 w-16 h-16 rounded-full bg-surface-container flex items-center justify-center shadow-[0_0_24px_rgba(124,58,237,0.35)] border border-white/5 transition-transform duration-500 group-hover:scale-110 relative z-10">
                {feature.icon}
              </div>

              <h3 className="font-extrabold text-xl text-on-surface mb-3 tracking-tight">
                <EditableText textKey={`about_feature_${feature.id}_title`} defaultText={feature.title} section="ABOUT" />
>>>>>>> 82fb47b (modification in course 1slklñ111)
              </h3>
            </div>

<<<<<<< HEAD
            {/* Botón Admin para Cambiar/Agregar Video */}
            {isAdmin && (
              <button
                onClick={() => {
                  setInputUrl(videoUrl);
                  setIsEditing(true);
                }}
                className="flex items-center gap-2 text-xs font-['Montserrat'] uppercase tracking-widest text-[#cba394] hover:text-[#b07d6b] border border-[#cba394]/40 hover:border-[#cba394] px-4 py-2 transition-all duration-300 rounded-sm bg-[#f9f3f2]/50"
              >
                <PencilSquareIcon className="w-4 h-4" />
                <span>{videoUrl ? "Editar Link de Video" : "Cargar Link de Video"}</span>
              </button>
            )}
          </div>

          {/* Toast de confirmación */}
          {savedSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-['Montserrat'] rounded flex items-center gap-2"
            >
              <CheckIcon className="w-4 h-4 text-emerald-600" />
              <span>¡El link del video se guardó correctamente!</span>
=======
              <p className="text-sm text-on-surface-variant leading-relaxed">
                <EditableText textKey={`about_feature_${feature.id}_desc`} defaultText={feature.description} section="ABOUT" />
              </p>
>>>>>>> 82fb47b (modification in course 1slklñ111)
            </motion.div>
          )}

          {/* Reproductor Horizontal (Aspect Ratio 16:9) */}
          <div className="relative w-full aspect-video bg-[#1a1a1a] rounded-sm overflow-hidden border border-[#cba394]/30 shadow-[0_15px_35px_rgba(0,0,0,0.08)] group">
            {embedUrl ? (
              <iframe
                src={embedUrl}
                title="Historia de la Empresa - LuPetruccelli"
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-[#f9f3f2]/60 text-center border border-dashed border-[#cba394]/50">
                <VideoCameraIcon className="w-16 h-16 text-[#cba394] mb-4 stroke-[1]" />
                <h4 className="font-['Montserrat'] uppercase tracking-widest text-[#333333] text-sm mb-2 font-medium">
                  Video Institucional
                </h4>
                <p className="font-sans font-light text-xs text-[#333333]/70 max-w-md mb-6">
                  {isAdmin
                    ? "Aún no has configurado el video de la historia de la empresa. Hacé clic en 'Cargar Link de Video' arriba para ingresar el enlace de YouTube."
                    : "Próximamente podrás conocer nuestra historia a través de nuestro video institucional."}
                </p>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setInputUrl(videoUrl);
                      setIsEditing(true);
                    }}
                    className="bg-[#cba394] hover:bg-[#b07d6b] text-white font-['Montserrat'] text-[11px] uppercase tracking-[0.2em] px-6 py-3 transition-colors duration-300 rounded-sm"
                  >
                    Cargar Link de YouTube
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>

        {/* Modal de edición para Admin */}
        <AnimatePresence>
          {isEditing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white max-w-lg w-full p-8 rounded-sm shadow-2xl border border-[#cba394]/30 relative"
              >
                <button
                  onClick={() => setIsEditing(false)}
                  className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <XMarkIcon className="w-6 h-6" />
                </button>

                <div className="flex items-center gap-3 mb-6">
                  <VideoCameraIcon className="w-7 h-7 text-[#cba394]" strokeWidth={1.5} />
                  <h3 className="font-['Montserrat'] uppercase tracking-widest text-[#333333] font-medium text-base">
                    Configurar Video de YouTube
                  </h3>
                </div>

                <p className="text-xs text-gray-600 mb-6 font-sans leading-relaxed">
                  Pegá el enlace directo del video de YouTube de la empresa (por ejemplo: <span className="font-mono text-[#cba394]">https://www.youtube.com/watch?v=...</span> o <span className="font-mono text-[#cba394]">https://youtu.be/...</span>).
                </p>

                <form onSubmit={handleSaveVideoUrl} className="space-y-6">
                  <div>
                    <label className="block text-[11px] font-['Montserrat'] uppercase tracking-wider text-[#333333] mb-2 font-medium">
                      Link de YouTube
                    </label>
                    <input
                      type="url"
                      value={inputUrl}
                      onChange={(e) => setInputUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      required
                      className="w-full px-4 py-3 border border-[#cba394]/40 rounded-sm text-xs font-sans text-[#333333] focus:outline-none focus:border-[#cba394] focus:ring-1 focus:ring-[#cba394]"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-5 py-2.5 text-xs font-['Montserrat'] uppercase tracking-wider text-gray-500 hover:text-gray-700 transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 bg-[#cba394] hover:bg-[#b07d6b] text-white text-xs font-['Montserrat'] uppercase tracking-[0.2em] transition-colors rounded-sm shadow-sm"
                    >
                      Guardar Link
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* CTA */}
        <motion.div
          className="text-center mt-24 bg-surface-container-lowest/80 backdrop-blur-md rounded-2xl md:rounded-3xl shadow-xl border border-white/5 p-10 md:p-16 max-w-4xl mx-auto relative overflow-hidden"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 1, ease: "easeOut" }}
        >
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[220px] bg-primary-container/25 blur-[100px] pointer-events-none rounded-full" />
          <div className="relative z-10">
            <h3 className="text-2xl md:text-3xl font-extrabold text-on-surface mb-8 tracking-tight">
              <EditableText textKey="about_cta_title" defaultText="Ready to break the language barrier?" section="ABOUT" />
            </h3>
            <NavLink to="/products">
              <button className="inline-flex items-center gap-3 mx-auto px-8 py-3.5 rounded-full text-sm font-semibold tracking-wide text-white bg-bloom-600 hover:bg-bloom-700 shadow-pill transition-all transform hover:-translate-y-0.5">
                <MicrophoneIcon className="w-5 h-5" />
                <EditableText textKey="about_cta_btn" defaultText="Start Practicing Now" section="ABOUT" />
              </button>
            </NavLink>
            <p className="mt-8 font-bold text-[11px] text-on-surface-variant uppercase tracking-widest">
              <EditableText textKey="about_cta_sub" defaultText="Over 100+ Scenarios Available" section="ABOUT" />
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default About;
