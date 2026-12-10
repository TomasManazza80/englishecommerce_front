<<<<<<< HEAD
import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSearch, faChevronLeft, faChevronRight, faCartPlus } from "@fortawesome/free-solid-svg-icons";
import axios from "axios";
import { useNavigate, Link } from 'react-router-dom';
import CombosHome from "../CombosHome/CombosHome.jsx";


// Estilo de carga para el esqueleto
const SkeletonCard = () => (
    <div className="h-[150px] sm:h-[400px] lg:h-[450px] bg-gray-100 rounded-xl sm:rounded-[2rem] animate-pulse" />
);

const optimizeImage = (url) => {
    if (!url) return "https://via.placeholder.com/150";
    if (url.includes('imagekit.io')) {
        return `${url}?tr=w-500,f-webp,q-80`;
    }
    if (url.includes('cloudinary.com')) {
        return url.replace('/upload/', '/upload/w_500,f_webp,q_auto/');
    }
    return url;
};

const LuStyles = `
@import url('https://fonts.googleapis.com/css2?family=Great+Vibes&family=Lato:wght@300;400&family=Montserrat:wght@300;400;500&display=swap');
.lu-title { font-family: 'Montserrat', sans-serif; text-transform: uppercase; letter-spacing: 0.15em; }
.lu-body { font-family: 'Lato', sans-serif; font-weight: 300; }
.lu-script { font-family: 'Inter', sans-serif; font-size: clamp(2rem, 4vw, 2.5rem); color: #cba394; }
`;

const Hero = () => {
    const [index, setIndex] = useState(0);
    const [slides, setSlides] = useState([]);
    const [products, setProducts] = useState([]);
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [filteredProducts, setFilteredProducts] = useState([]);
    const [showResults, setShowResults] = useState(false);
    const [likedProducts, setLikedProducts] = useState([]);

    const API_URL = import.meta.env.VITE_API_URL;

    // Cargar likes desde localStorage al montar
    useEffect(() => {
        const savedLikes = JSON.parse(localStorage.getItem('lu_liked_products')) || [];
        setLikedProducts(savedLikes);
    }, []);

    const handleToggleLike = async (e, productId) => {
        e.preventDefault();
        e.stopPropagation();

        const isLiked = likedProducts.includes(productId);
        let updatedLikes;

        if (isLiked) {
            updatedLikes = likedProducts.filter(id => id !== productId);
        } else {
            updatedLikes = [...likedProducts, productId];
        }

        setLikedProducts(updatedLikes);
        localStorage.setItem('lu_liked_products', JSON.stringify(updatedLikes));

        try {
            await axios.patch(`${API_URL}/products/${productId}/like`, { isIncrement: !isLiked });
        } catch (error) {
            console.error("Error toggling like:", error);
        }
    };
    const navigate = useNavigate();
    const heroRef = useRef(null);

    // 1. Obtener contenido del CMS para el Hero
    useEffect(() => {
        const fetchCMS = async () => {
            try {
                const res = await axios.get(`${API_URL}/api/hero-slider`);
                const heroItems = res.data;

                if (heroItems && heroItems.length > 0) {
                    setSlides(heroItems);
                } else {
                    setSlides([{ id: 0, title: "LUPETRUCCELLI", subtitle: "Handmade Candle", label: "BOUTIQUE", image: "" }]);
                }
            } catch (error) {
                console.error("Error fetching CMS content", error);
            }
        };
        fetchCMS();
    }, [API_URL]);

    // 2. Obtener productos para el grid
    useEffect(() => {
        const fetchProducts = async () => {
            try {
                setLoadingProducts(true);
                const res = await axios.get(`${API_URL}/products?limit=16`);
                setProducts(res.data.products || res.data || []);
            } catch (error) {
                console.error("Error fetching products", error);
            } finally {
                setLoadingProducts(false);
            }
        };
        fetchProducts();
    }, [API_URL]);

    // Navegación del carrusel
    const nextSlide = useCallback(() => {
        if (slides.length === 0) return;
        setIndex((prev) => (prev + 1) % slides.length);
    }, [slides]);

    const prevSlide = useCallback(() => {
        if (slides.length === 0) return;
        setIndex((prev) => (prev - 1 + slides.length) % slides.length);
    }, [slides]);
=======
import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from 'react-router-dom';
import authContext from "../../store/store";
import { useContext } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PresentationControls, Float, Html, ContactShadows, Environment, RoundedBox } from "@react-three/drei";
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import * as THREE from 'three';
import EditableText from '../EditableText/EditableText';

const PhonePlaceholder = ({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, delay = 0.2, animateFromY = -10, screenType = 'assistant' }) => {
    const groupRef = useRef();
    const [started, setStarted] = useState(false);
>>>>>>> 82fb47b (modification in course 1slklñ111)

    useEffect(() => {
        const timer = setTimeout(() => setStarted(true), delay * 1000);
        return () => clearTimeout(timer);
    }, [delay]);

    useFrame((state, delta) => {
        if (!groupRef.current) return;
        if (started) {
            groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, position[1], 4, delta);
            groupRef.current.position.z = THREE.MathUtils.damp(groupRef.current.position.z, position[2], 4, delta);
            groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, rotation[0], 4, delta);
            groupRef.current.rotation.y = THREE.MathUtils.damp(groupRef.current.rotation.y, rotation[1], 4, delta);
            groupRef.current.rotation.z = THREE.MathUtils.damp(groupRef.current.rotation.z, rotation[2], 4, delta);
        }
    });

    return (
        <group 
            ref={groupRef}
            position={[position[0], animateFromY, position[2] + 4]}
            rotation={[-1.5, 2, -0.5]}
            scale={scale}
        >
            {/* Titanium Frame */}
            <RoundedBox args={[2.8, 5.8, 0.3]} radius={0.35} smoothness={32} castShadow receiveShadow>
                <meshStandardMaterial color="#9ca3af" roughness={0.15} metalness={0.9} />
            </RoundedBox>
            
            {/* Front Screen Black Bezel */}
            <RoundedBox args={[2.7, 5.7, 0.31]} radius={0.3} smoothness={32} position={[0, 0, 0.01]}>
                <meshBasicMaterial color="#050505" />
            </RoundedBox>

            {/* Dynamic Island */}
            <RoundedBox args={[0.8, 0.22, 0.33]} radius={0.11} smoothness={16} position={[0, 2.5, 0.02]}>
                <meshBasicMaterial color="#000000" />
            </RoundedBox>

            {/* Action Button (Left) */}
            <RoundedBox args={[0.05, 0.3, 0.1]} radius={0.02} position={[-1.41, 1.5, 0]}>
                <meshStandardMaterial color="#9ca3af" roughness={0.2} metalness={0.8} />
            </RoundedBox>
            {/* Volume Up (Left) */}
            <RoundedBox args={[0.05, 0.4, 0.1]} radius={0.02} position={[-1.41, 0.9, 0]}>
                <meshStandardMaterial color="#9ca3af" roughness={0.2} metalness={0.8} />
            </RoundedBox>
            {/* Volume Down (Left) */}
            <RoundedBox args={[0.05, 0.4, 0.1]} radius={0.02} position={[-1.41, 0.3, 0]}>
                <meshStandardMaterial color="#9ca3af" roughness={0.2} metalness={0.8} />
            </RoundedBox>
            {/* Power Button (Right) */}
            <RoundedBox args={[0.05, 0.6, 0.1]} radius={0.02} position={[1.41, 1.0, 0]}>
                <meshStandardMaterial color="#9ca3af" roughness={0.2} metalness={0.8} />
            </RoundedBox>

            {/* Camera Bump (Back) */}
            <RoundedBox args={[1.2, 1.2, 0.34]} radius={0.3} smoothness={16} position={[-0.65, 2.1, -0.05]}>
                <meshStandardMaterial color="#d1d5db" roughness={0.2} metalness={0.7} />
            </RoundedBox>

<<<<<<< HEAD
                        {/* TEXTO: Superpuesto con Blur en móvil, Mitad izquierda estática en PC */}
                        <div className="relative z-10 w-full md:w-1/2 h-full flex flex-col justify-center items-center text-center px-4 sm:px-10 z-10 bg-white/40 backdrop-blur-md md:bg-transparent md:backdrop-blur-none md:order-first">
                            <AnimatePresence mode="wait">
                                <motion.div
                                    key={slides[index]?.id || 'empty'}
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: 20 }}
                                    transition={{ duration: 0.8 }}
                                    className="w-full max-w-lg"
                                >
                                    <span className="text-[10px] sm:text-xs md:text-xs tracking-[0.3em] md:tracking-[0.5em] text-gray-700 md:text-gray-400 mb-2 md:mb-6 block uppercase font-medium">
                                        {slides[index]?.label}
                                    </span>
                                    <h1 className="text-3xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-serif text-[#1a1a1a] mb-2 md:mb-4 tracking-tighter leading-tight drop-shadow-sm md:drop-shadow-none">
                                        {slides[index]?.title}
                                    </h1>
                                    <p className="text-sm sm:text-base md:text-xl font-light text-gray-800 md:text-gray-500 italic mb-6 md:mb-10 font-medium md:font-light">
                                        {slides[index]?.subtitle}
                                    </p>
                                </motion.div>
                            </AnimatePresence>
                        </div>
                    </div>

                    {/* 2. CINTA ONDEANTE 1 */}
                    <div className="mt-[-80px] sm:mt-[-60px] md:mt-[-200px] absolute top-1/2 left-0 w-[180%] sm:w-[150%] md:w-[120%] -translate-x-[5%] -translate-y-1/2 pointer-events-none z-20 overflow-visible rotate-[-1deg]">
                        <svg viewBox="0 0 1000 150" className="w-full overflow-visible">
                            <path id="wavePath1" d="M0,80 C150,20 350,140 500,80 C650,20 850,140 1000,80" fill="none" />
                            <use href="#wavePath1" stroke="#e0d7cc" strokeWidth="50" fill="none" className="opacity-90 md:opacity-80" strokeLinecap="round" />
                            <text className="text-[9px] sm:text-[10px] md:text-[13px] uppercase tracking-[0.15em] md:tracking-[0.25em] font-serif fill-[#5a4d40]">
                                <textPath href="#wavePath1" startOffset="0%">
                                    Our best sellers - Gentle scents - Discover our new products - Our best sellers - Gentle scents - Discover our new products
                                    <animate attributeName="startOffset" from="0%" to="-50%" dur="25s" repeatCount="indefinite" />
                                </textPath>
                            </text>
                        </svg>
                    </div>

                    {/* 3. CINTA ONDEANTE 2 */}
                    <div className="hidden md:block mt-[200px] absolute top-1/2 left-0 w-[120%] -translate-x-[5%] -translate-y-1/2 pointer-events-none z-20 overflow-visible rotate-[-1deg]">
                        <svg viewBox="0 0 1000 150" className="w-full overflow-visible">
                            <path id="wavePath2" d="M0,80 C150,20 350,140 500,80 C650,20 850,140 1000,80" fill="none" />
                            <use href="#wavePath2" stroke="#e0d7cc" strokeWidth="50" fill="none" className="opacity-80" strokeLinecap="round" />
                            <text className="text-[13px] uppercase tracking-[0.25em] font-serif fill-[#5a4d40]">
                                <textPath href="#wavePath2" startOffset="0%">
                                    Our best sellers - Gentle scents - Discover our new products - Our best sellers - Gentle scents - Discover our new products
                                    <animate attributeName="startOffset" from="0%" to="-50%" dur="25s" repeatCount="indefinite" />
                                </textPath>
                            </text>
                        </svg>
                    </div>

                    {/* FLECHAS DE NAVEGACIÓN */}
                    <button onClick={prevSlide} className="absolute left-2 md:left-6 z-40 text-gray-600 md:text-gray-300 hover:text-black md:hover:text-gray-600 transition-colors hidden md:block">
                        <FontAwesomeIcon icon={faChevronLeft} size="lg" />
                    </button>
                    <button onClick={nextSlide} className="absolute right-2 md:right-6 z-40 text-gray-600 md:text-gray-300 hover:text-black md:hover:text-gray-600 transition-colors hidden md:block">
                        <FontAwesomeIcon icon={faChevronRight} size="lg" />
                    </button>

                    {/* OVERLAY OSCURO SUTIL PARA CONTRASTE DEL BUSCADOR */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent z-50 pointer-events-none"></div>
                </div>

                {/* SEARCH BAR (Liberado del overflow-hidden y con z-[100] elevado) */}
                <div className="absolute bottom-6 md:bottom-12 left-1/2 -translate-x-1/2 w-[90%] md:w-[70%] max-w-3xl px-2 md:px-0 z-[100] flex flex-col items-center">
                    <motion.div 
                        initial={{ y: 80, width: "64px", height: "64px", borderRadius: "32px", opacity: 0 }}
                        animate={{ 
                            y: 0, 
                            width: "100%", 
                            height: "auto",
                            borderRadius: (showResults && filteredProducts.length > 0) ? "16px 16px 0 0" : "16px", 
                            opacity: 1 
                        }}
                        transition={{ duration: 0.8, type: "spring", bounce: 0.4, delay: 0.3 }}
                        className={`relative group flex items-center bg-white/95 backdrop-blur-xl shadow-2xl border border-[#e0d7cc] transition-colors focus-within:border-[#8b5e3c] focus-within:ring-4 focus-within:ring-[#8b5e3c]/20 hover:bg-white overflow-hidden ${showResults && filteredProducts.length > 0 ? "border-b-0" : ""}`}
                    >
                        <div className="absolute left-0 top-0 bottom-0 w-[64px] flex justify-center items-center pointer-events-none z-20">
                            <FontAwesomeIcon icon={faSearch} className="text-[#8b5e3c] text-sm md:text-lg opacity-60 group-focus-within:opacity-100 transition-opacity" />
                        </div>
                        <input
                            type="text"
                            placeholder="BUSCAR AROMA..."
                            className="w-full py-4 md:py-5 pl-[64px] pr-[64px] text-center text-[10px] md:text-sm tracking-[0.2em] md:tracking-[0.25em] uppercase bg-transparent border-none focus:outline-none focus:ring-0 placeholder-gray-400 text-gray-800 font-medium relative z-10"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                if (e.target.value === "") setShowResults(false);
                            }}
                        />
                    </motion.div>

                    <AnimatePresence>
                        {showResults && filteredProducts.length > 0 && (
                            <motion.div
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                transition={{ duration: 0.2 }}
                                className="absolute top-[100%] left-0 right-0 bg-white/95 backdrop-blur-xl border border-[#e0d7cc] border-t-0 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.15)] max-h-[50vh] md:max-h-[60vh] overflow-y-auto z-[110] rounded-b-2xl custom-scrollbar w-full"
                            >
                                    {filteredProducts.map((prod) => {
                                        const totalStock = prod.variantes?.reduce((acc, curr) => acc + (Number(curr.stock) || 0), 0) || 0;
                                        const isAvailable = totalStock > 0;
                                        return (
                                            <Link to={`/product/${prod.id}`} key={prod.id} className="relative flex items-center gap-4 md:gap-6 p-4 md:p-6 hover:bg-[#F9F7F2] transition-colors border-b border-gray-100/50 last:border-none group min-w-0 pr-14 md:pr-20">
                                                <div className="w-12 h-12 md:w-20 md:h-20 flex-shrink-0 overflow-hidden rounded-lg md:rounded-2xl bg-gray-50 shadow-sm">
                                                    <img src={optimizeImage(prod.imagenes?.[0] || prod.image)} alt={prod.nombre} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                                                </div>
                                                <div className="text-left flex-1 min-w-0">
                                                    <h4 className="lu-title text-[10px] md:text-sm font-bold text-[#333333] truncate mb-1">{prod.nombre}</h4>
                                                    <p className="lu-body text-[9px] md:text-xs text-gray-400 tracking-[0.1em] md:tracking-[0.15em] uppercase mb-1.5 truncate">{prod.marca || 'LU PETRUCCELLI'}</p>
                                                    {prod.variantes && prod.variantes.some(v => Number(v.precioAlPublico) > 0) && (
                                                        <div className="lu-title text-[11px] md:text-sm text-[#b07d6b] font-bold">
                                                            ${Math.min(...prod.variantes.map(v => Number(v.precioAlPublico) || 0).filter(p => p > 0)).toLocaleString('es-AR')}
                                                        </div>
                                                    )}
                                                </div>
                                                {isAvailable ? (
                                                    <div className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 w-10 h-10 md:w-12 md:h-12 bg-[#333333] text-white rounded-full flex justify-center items-center shadow-lg hover:bg-[#b07d6b] hover:scale-110 transition-all duration-300 flex-shrink-0 z-10 cursor-pointer">
                                                        <FontAwesomeIcon icon={faCartPlus} className="text-xs md:text-sm" />
                                                    </div>
                                                ) : (
                                                    <div className="absolute right-4 md:right-6 top-1/2 -translate-y-1/2 w-10 h-10 md:w-12 md:h-12 bg-gray-100 text-gray-400 rounded-full flex justify-center items-center disabled z-10 opacity-60">
                                                        <FontAwesomeIcon icon={faCartPlus} className="text-xs md:text-sm" />
                                                    </div>
                                                )}
                                            </Link>
                                        )
                                    })}
                                </motion.div>
                            )}
                        </AnimatePresence>
                </div>
            </div>

            {/* SECTION: COMBOS & PROMOCIONES CAROUSEL */}
            <CombosHome />

            {/* SECTION: PRODUCT GRID */}
            <div className="relative w-full bg-white pt-6 sm:pt-10 md:pt-24 pb-16 sm:pb-24 md:pb-32">
                <div className="container mx-auto px-2 sm:px-6 md:px-12 lg:px-24">
                    <div className="text-center mb-6 sm:mb-12 md:mb-16 mt-2">
                        <span className="lu-script block mb-1 sm:mb-2 text-[#cba394]">Novedades</span>
                        <h2 className="lu-title text-lg sm:text-2xl md:text-4xl text-[#333333] tracking-[0.1em] sm:tracking-[0.15em]">Nuestros Productos</h2>
                    </div>

                    {loadingProducts ? (
                        <div className="grid grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-6 lg:gap-8 gap-y-6 sm:gap-y-12 lg:gap-y-16">
                            {[...Array(8)].map((_, i) => (
                                <SkeletonCard key={i} />
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-6 lg:gap-8 gap-y-6 sm:gap-y-12 lg:gap-y-16">
                            {products.map((product) => {
                                const stockVariant = product.variantes?.find(v => Number(v.stock) > 0) || (product.variantes?.length > 0 ? product.variantes[0] : null);
                                const price = stockVariant?.precioAlPublico || product.precioVenta || 0;
                                const totalStock = product.variantes?.reduce((acc, curr) => acc + (Number(curr.stock) || 0), 0) || 0;
                                const isAvailable = totalStock > 0;

                                return (
                                    <Link to={`/product/${product.id}`} key={product.id} className="block group h-full">
                                        <motion.div
                                            initial={{ opacity: 0, y: 20 }}
                                            whileInView={{ opacity: 1, y: 0 }}
                                            viewport={{ once: true }}
                                            className="lu-card h-full flex flex-col relative overflow-hidden rounded-xl sm:rounded-[2rem] shadow-sm hover:shadow-md transition-shadow"
                                        >
                                            <div className="relative w-full aspect-square bg-[#ffffff] overflow-hidden">
                                                <img
                                                    src={optimizeImage(product.imagenes?.[0] || product.image)}
                                                    alt={product.nombre}
                                                    loading="lazy"
                                                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                                                />

                                                <div className="absolute top-2 sm:top-4 left-2 sm:left-4 right-2 sm:right-4 flex justify-between items-start z-10">
                                                    <div className="flex items-center flex-wrap gap-1 sm:gap-2">
                                                        {!isAvailable ? (
                                                            <span className="bg-[#f9f3f2] text-[#b07d6b] text-[6px] sm:text-[10px] md:text-xs font-semibold px-1 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-sm">Agotado</span>
                                                        ) : (
                                                            <>
                                                                {Number(product.descuento) > 0 && (
                                                                    <span className="bg-white/90 backdrop-blur-sm text-[#333333] text-[6px] sm:text-[10px] md:text-xs font-semibold px-1 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-sm">-{product.descuento}%</span>
                                                                )}
                                                                <span className="bg-white/90 backdrop-blur-sm text-[#b07d6b] text-[6px] sm:text-[10px] md:text-xs font-semibold px-1 sm:px-3 py-0.5 sm:py-1 rounded-full shadow-sm hidden xs:block">Bestseller</span>
                                                            </>
                                                        )}
                                                    </div>
                                                    {(() => {
                                                        const isLiked = likedProducts.includes(product.id);
                                                        return (
                                                            <button
                                                                onClick={(e) => handleToggleLike(e, product.id)}
                                                                className={`bg-white/70 backdrop-blur-sm p-1 sm:p-2 rounded-full transition-colors shadow-sm ${isLiked ? 'text-red-500' : 'text-gray-400 hover:text-red-400'}`}
                                                            >
                                                                <svg className="w-3 h-3 sm:w-5 sm:h-5" fill={isLiked ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"></path></svg>
                                                            </button>
                                                        );
                                                    })()}
                                                </div>

                                                <div className="hidden md:flex absolute bottom-4 sm:bottom-5 left-4 sm:left-5 items-center z-10 transition-opacity duration-300 group-hover:opacity-0">
                                                    <div className="flex items-center bg-white/70 backdrop-blur-md p-1 sm:p-1.5 rounded-full shadow-sm">
                                                        <div className="w-3 h-3 sm:w-4 sm:h-4 rounded-full bg-[#fcd34d] border-2 border-white z-30"></div>
                                                        <div className="w-3 h-3 sm:w-4 sm:h-4 rounded-full bg-[#333333] border-2 border-white -ml-1 sm:-ml-1.5 z-20"></div>
                                                        <div className="w-3 h-3 sm:w-4 sm:h-4 rounded-full bg-[#93c5fd] border-2 border-white -ml-1 sm:-ml-1.5 z-10"></div>
                                                        <span className="text-[8px] sm:text-[10px] text-[#333333] font-medium ml-1 sm:ml-1.5 px-1">+5</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex flex-col px-2 sm:px-5 md:px-6 pt-2 sm:pt-6 pb-3 sm:pb-8 bg-[#f9f3f2] flex-1 justify-between">
                                                <div>
                                                    <span className="lu-title text-[6px] sm:text-[9px] text-[#999999] mb-0.5 block">{product.categoria || 'Colección'}</span>
                                                    <h3 className="lu-title text-[8px] sm:text-[12px] md:text-[13px] text-[#333333] font-bold tracking-tight leading-tight truncate mt-0.5">{product.nombre}</h3>
                                                    <p className="lu-body text-[7px] sm:text-[11px] text-[#999999] mt-0.5 truncate w-full">{product.marca || 'LuPetruccelli'}</p>
                                                </div>

                                                <div className="flex items-baseline gap-1 sm:gap-2 mt-2 sm:mt-4 pr-6 sm:pr-12">
                                                    <span className="lu-title text-[10px] sm:text-lg md:text-xl font-bold text-[#333333]">{formatPrice(price)}</span>
                                                    <span className="text-[7px] sm:text-xs text-[#999999] line-through font-medium">{formatPrice(price * 1.5)}</span>
                                                </div>
                                            </div>

                                            {isAvailable ? (
                                                <div
                                                    className="absolute bottom-2 right-2 sm:bottom-6 sm:right-6 w-6 h-6 sm:w-11 sm:h-11 bg-[#333333] text-white rounded-full flex justify-center items-center shadow-lg hover:bg-black transition-all z-30 hover:scale-110"
                                                    aria-label="Agregar al carrito"
                                                >
                                                    <FontAwesomeIcon icon={faCartPlus} className="text-[8px] sm:text-sm" />
                                                </div>
                                            ) : (
                                                <div className="absolute bottom-2 right-2 sm:bottom-6 sm:right-6 w-6 h-6 sm:w-11 sm:h-11 bg-gray-100 text-gray-400 rounded-full flex justify-center items-center disabled z-30 opacity-60">
                                                    <FontAwesomeIcon icon={faCartPlus} className="text-[8px] sm:text-sm" />
                                                </div>
                                            )}
                                        </motion.div>
                                    </Link>
                                );
                            })}
=======
            {/* HTML Screen Interface */}
            <Html transform distanceFactor={3.65} position={[0, 0, 0.175]} zIndexRange={[100, 0]} occlude="blending">
                <div className="flex flex-col items-center relative" style={{ backgroundColor: '#f8f9fa', width: '270px', height: '570px', boxShadow: 'inset 0 0 15px rgba(0,0,0,0.05)' }}>
                    
                    {/* Header */}
                    <div className="w-full flex justify-between items-center px-6 pt-8 pb-4 z-20 relative">
                        <span className="text-black font-bold text-sm">10:10</span>
                        <div className="flex gap-1 items-center">
                            <div className="w-4 h-3 bg-black rounded-sm"></div>
                            <div className="w-3 h-3 bg-black rounded-full"></div>
                        </div>
                    </div>

                    {screenType === 'scenarios' && (
                        <div className="w-full px-6 flex-1 flex flex-col z-20 relative pt-2">
                            <h2 className="text-black font-black text-xl mb-4">Travel Scenarios</h2>
                            <div className="flex flex-col gap-3">
                                <div className="bg-white p-3 shadow-sm border border-gray-100 flex items-center gap-3" style={{ borderRadius: '16px' }}>
                                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl" style={{ backgroundColor: '#f8f3f6' }}>✈️</div>
                                    <div>
                                        <h3 className="font-bold text-gray-800 text-sm">At the Airport</h3>
                                        <p className="text-gray-400" style={{ fontSize: '10px' }}>5 phrases</p>
                                    </div>
                                </div>
                                <div className="bg-white p-3 shadow-sm border border-gray-100 flex items-center gap-3 border-l-4" style={{ borderRadius: '16px', borderLeftColor: '#9b59b6' }}>
                                    <div className="w-10 h-10 text-white rounded-xl flex items-center justify-center text-xl" style={{ backgroundColor: '#9b59b6' }}>🏨</div>
                                    <div>
                                        <h3 className="font-bold text-gray-800 text-sm">Checking In</h3>
                                        <p className="text-gray-400" style={{ fontSize: '10px' }}>8 phrases</p>
                                    </div>
                                </div>
                                <div className="bg-white p-3 shadow-sm border border-gray-100 flex items-center gap-3 opacity-50" style={{ borderRadius: '16px' }}>
                                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl" style={{ backgroundColor: '#f8f3f6' }}>🍝</div>
                                    <div>
                                        <h3 className="font-bold text-gray-800 text-sm">Restaurant</h3>
                                        <p className="text-gray-400" style={{ fontSize: '10px' }}>Locked</p>
                                    </div>
                                </div>
                            </div>
>>>>>>> 82fb47b (modification in course 1slklñ111)
                        </div>
                    )}

                    {screenType === 'speaking' && (
                        <div className="w-full h-full absolute inset-0 pt-16 flex flex-col items-center z-10" style={{ background: 'linear-gradient(to bottom, #f9f1f7, #efe4f2)' }}>
                            <div className="text-white p-3 mb-6 w-10/12 text-center font-black shadow-lg uppercase tracking-widest text-xs mt-4" style={{ backgroundColor: '#9b59b6', borderRadius: '16px' }}>
                                LISTENING
                            </div>
                            <div className="w-20 h-20 bg-white rounded-full flex items-center justify-center text-3xl shadow-2xl animate-pulse mb-6 relative">
                                <div className="absolute inset-0 rounded-full animate-ping opacity-20" style={{ backgroundColor: '#9b59b6' }}></div>
                                🎙️
                            </div>
                            <div className="bg-white/60 p-3 border border-white mx-6 text-center shadow-sm" style={{ borderRadius: '16px' }}>
                                <p className="text-gray-800 text-sm font-medium italic">"I would like to book a double room for tonight..."</p>
                            </div>
                            <div className="flex gap-2 w-full justify-center mt-auto mb-20 items-center">
                                {[1,2,3,4,5].map(i => (
                                    <div key={i} className="w-1.5 rounded-full animate-bounce" style={{ backgroundColor: '#9b59b6', animationDelay: `${i*0.1}s`, height: `${Math.floor(Math.random() * 20) + 15}px`}}></div>
                                ))}
                            </div>
                        </div>
                    )}

                    {screenType === 'feedback' && (
                        <div className="w-full px-6 flex-1 flex flex-col items-center z-20 relative pt-2">
                            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-2">
                                <span className="text-3xl">🏆</span>
                            </div>
                            <h2 className="text-black font-black text-2xl mb-1 text-center">Great Job!</h2>
                            <p className="text-gray-400 font-bold uppercase tracking-widest mb-4" style={{ fontSize: '10px' }}>Fluency Score: <span className="text-green-500">92%</span></p>
                            
                            <div className="w-full bg-white p-3 shadow-sm border border-gray-100 text-left" style={{ borderRadius: '16px' }}>
                                <p className="font-black uppercase tracking-widest mb-1 flex items-center gap-1" style={{ fontSize: '10px', color: '#9b59b6' }}>
                                    <span style={{ color: '#9b59b6' }}>✨</span> CORRECTION
                                </p>
                                <p className="text-gray-500 line-through mb-1" style={{ fontSize: '11px' }}>"I want go to airport"</p>
                                <p className="text-xs font-bold text-gray-800">"I want <span style={{ color: '#9b59b6' }}>to</span> go to <span style={{ color: '#9b59b6' }}>the</span> airport."</p>
                            </div>
                            <button className="w-full text-white py-3 text-sm font-bold mt-auto mb-4 shadow-xl" style={{ backgroundColor: '#1d1d1d', borderRadius: '12px' }}>
                                Next Scenario
                            </button>
                        </div>
                    )}

                    <div className="w-full py-6 flex flex-col items-center justify-center mt-auto z-20 relative" style={{ backgroundColor: '#e9ecef' }}>
                        <span className="font-bold text-gray-500 mb-4" style={{ fontSize: '10px' }}>©2024 English AI</span>
                        <div className="w-20 h-1 bg-black rounded-full mt-2"></div>
                    </div>

                    {/* WebGL Masking Fix: CSS Inverted Rounded Corners to perfectly blend with the #050505 Titanium Bezel */}
                    <div className="absolute top-0 left-0 z-[100] pointer-events-none" style={{ width: '42px', height: '42px', background: 'radial-gradient(circle at 100% 100%, transparent 41px, #050505 42px)' }}></div>
                    <div className="absolute top-0 right-0 z-[100] pointer-events-none" style={{ width: '42px', height: '42px', background: 'radial-gradient(circle at 0% 100%, transparent 41px, #050505 42px)' }}></div>
                    <div className="absolute bottom-0 left-0 z-[100] pointer-events-none" style={{ width: '42px', height: '42px', background: 'radial-gradient(circle at 100% 0%, transparent 41px, #050505 42px)' }}></div>
                    <div className="absolute bottom-0 right-0 z-[100] pointer-events-none" style={{ width: '42px', height: '42px', background: 'radial-gradient(circle at 0% 0%, transparent 41px, #050505 42px)' }}></div>
                </div>
            </Html>
        </group>
    );
};
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

const Hero = () => {
    const heroRef = useRef(null);
    const featuresRef = useRef(null);
    const scenariosRef = useRef(null);
    const navigate = useNavigate();
    const authCtx = useContext(authContext);

    const handleStartSpeaking = () => {
        if (authCtx.token) {
            navigate('/pronunciation');
        } else {
            navigate('/login');
        }
    };

    // ENGLISH BLOOM States
    const [tasks, setTasks] = useState([]);
    const [selectedTask, setSelectedTask] = useState(null);
    const [recordingSentenceIndex, setRecordingSentenceIndex] = useState(null);
    const [isRecording, setIsRecording] = useState(false);
    const [results, setResults] = useState({});
    const [evaluatingSentence, setEvaluatingSentence] = useState(null);
    const [courses, setCourses] = useState([]);
    
    const recognitionRef = useRef(null);
    const selectedTaskRef = useRef(null);
    const sentenceIndexRef = useRef(null);
    const transcriptRef = useRef('');

    useEffect(() => {
        const fetchTasks = async () => {
            try {
                const res = await axios.get(`${API_URL}/api/pronunciation/tasks`);
                setTasks(res.data.slice(0, 3)); // Only first 3 for Home Page
            } catch (err) {
                console.error("Error fetching tasks for hero:", err);
            }
        };
        fetchTasks();

        const fetchCourses = async () => {
            try {
                const response = await fetch(`${API_URL}/products`);
                const data = await response.json();
                if (Array.isArray(data)) {
                    const loadedCourses = data.filter(p => p.esInfoproducto);
                    setCourses(loadedCourses);
                }
            } catch (error) {
                console.error("Error fetching courses:", error);
            }
        };
        fetchCourses();

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = true;
            recognitionRef.current.interimResults = true;
            recognitionRef.current.lang = 'en-US';

            recognitionRef.current.onresult = (event) => {
                let currentTranscript = '';
                for (let i = 0; i < event.results.length; i++) {
                    currentTranscript += event.results[i][0].transcript + ' ';
                }
                transcriptRef.current = currentTranscript.trim();
            };

            recognitionRef.current.onend = () => {
                setIsRecording(false);
                if (transcriptRef.current && selectedTaskRef.current) {
                    evaluateSpeech(transcriptRef.current, selectedTaskRef.current, sentenceIndexRef.current);
                    transcriptRef.current = '';
                }
                setRecordingSentenceIndex(null);
            };
        }
    }, []);

    const startRecording = (task, sentenceIndex) => {
        if (!recognitionRef.current) return;
        setSelectedTask(task);
        selectedTaskRef.current = task;
        setRecordingSentenceIndex(sentenceIndex);
        sentenceIndexRef.current = sentenceIndex;
        transcriptRef.current = '';
        setIsRecording(true);
        recognitionRef.current.start();
    };

    const stopRecording = () => {
        if (recognitionRef.current && isRecording) {
            recognitionRef.current.stop();
            setIsRecording(false);
            setRecordingSentenceIndex(null);
        }
    };

    const evaluateSpeech = async (transcript, currentTask, sentenceIndex) => {
        try {
            const taskToEvaluate = currentTask || selectedTaskRef.current;
            if (!taskToEvaluate) return;

            setEvaluatingSentence({ taskId: taskToEvaluate.id, sentenceIndex });

            const res = await axios.post(`${API_URL}/api/pronunciation/evaluate`, {
                task_id: taskToEvaluate.id,
                transcribed_text: transcript,
                sentence_index: sentenceIndex,
                student_id: null
            });

            setResults(prev => ({
                ...prev,
                [taskToEvaluate.id]: {
                    ...(prev[taskToEvaluate.id] || {}),
                    [sentenceIndex]: res.data
                }
            }));
        } catch (error) {
            console.error("Evaluation error:", error);
        } finally {
            setEvaluatingSentence(null);
        }
    };

    const getEmojiForTask = (title) => {
        const t = title.toLowerCase();
        if (t.includes('airport') || t.includes('flight')) return '✈️';
        if (t.includes('hotel') || t.includes('room')) return '🏨';
        if (t.includes('restaurant') || t.includes('food')) return '🍝';
        if (t.includes('direction') || t.includes('map')) return '🗺️';
        return '🗣️';
    };

    // Fallback if no tasks from DB
    const displayTasks = tasks.length > 0 ? tasks : [
        { id: 'fake1', title: 'AT THE AIRPORT', expected_text: ['Where are you travelling today?'] },
        { id: 'fake2', title: 'IN A RESTAURANT', expected_text: ['What would you order?'] },
        { id: 'fake3', title: 'ASKING FOR DIRECTIONS', expected_text: ['How do I get to the train station?'] }
    ];

    return (
        <div ref={heroRef} className="min-h-screen bg-[#f8f3f6] text-[#1d1d1d] font-sans pt-20">
            {/* HERO SECTION */}
            <section className="relative overflow-hidden px-6 py-20 md:px-16 bg-gradient-to-br from-[#f9f1f7] to-[#efe4f2] min-h-[90vh] flex items-center">
                <div className="max-w-7xl mx-auto grid md:grid-cols-2 gap-14 items-center">
                    <motion.div 
                        className="z-10"
                        initial="hidden"
                        animate="visible"
                        variants={{
                            visible: { transition: { staggerChildren: 0.15, delayChildren: 0.2 } },
                            hidden: {}
                        }}
                    >
                        <motion.div variants={{ hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0, transition: { duration: 1, ease: "easeOut" } } }} className="hero-anim inline-block bg-[#f8f3f6] text-[#8d5d9a] px-6 py-2 rounded-full text-sm font-bold tracking-widest mb-6 shadow-sm border border-[#f0dff3]">
                            <EditableText textKey="hero_badge" defaultText="ENGLISH BLOOM PRACTICE" section="HERO" />
                        </motion.div>
                        <motion.h1 variants={{ hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0, transition: { duration: 1, ease: "easeOut" } } }} className="hero-anim text-5xl md:text-7xl font-black leading-tight mb-8 text-[#1d1d1d]">
                            <EditableText textKey="hero_title" defaultText="15 SPEAKING <br /> <span class='text-[#9b59b6]'>SCENARIOS</span> <br /> FOR TRAVEL" section="HERO" />
                        </motion.h1>
                        <motion.p variants={{ hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0, transition: { duration: 1, ease: "easeOut" } } }} className="hero-anim text-xl text-gray-600 leading-relaxed mb-10 max-w-xl font-light">
                            <EditableText textKey="hero_subtitle" defaultText="Practice real-life English conversations with feedback, pronunciation correction, fluency analysis, and speaking support." section="HERO" />
                        </motion.p>
                        <motion.div variants={{ hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0, transition: { duration: 1, ease: "easeOut" } } }} className="hero-anim flex flex-wrap gap-5">
                            <button onClick={handleStartSpeaking} className="bg-[#9b59b6] hover:bg-[#9d5fb0] text-white px-8 py-4 rounded-[20px] text-lg font-bold shadow-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl">
                                <EditableText textKey="hero_btn_1" defaultText="Start Speaking 🎙️" section="HERO" />
                            </button>
                            <button onClick={handleStartSpeaking} className="bg-white hover:bg-[#f8f3f6] border border-[#f0dff3] text-[#9b59b6] px-8 py-4 rounded-[20px] text-lg font-bold shadow-sm transition-all duration-300 hover:-translate-y-1">
                                <EditableText textKey="hero_btn_2" defaultText="View Scenarios ✈️" section="HERO" />
                            </button>
                        </motion.div>
                    </motion.div>

                    <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 1.2, delay: 0.3 }}
                        className="relative h-[600px] hero-anim z-10 w-full flex items-center justify-center order-first md:order-last"
                    >
                        <div className="w-full h-full cursor-grab active:cursor-grabbing">
                            <Canvas shadows camera={{ position: [0, 0, 10], fov: 45 }} className="w-full h-full pointer-events-auto">
                                <React.Suspense fallback={null}>
                                    <Environment preset="city" />
                                    <ambientLight intensity={0.5} />
                                    <directionalLight position={[10, 10, 5]} intensity={1} />
                                        
                                        <PresentationControls 
                                            global 
                                            rotation={[0, -0.3, 0]} 
                                            polar={[-0.1, 0.2]} 
                                            azimuth={[-0.5, 0.5]} 
                                            config={{ mass: 2, tension: 400 }} 
                                            snap={{ mass: 4, tension: 400 }}
                                        >
                                            <Float rotationIntensity={0.2} floatIntensity={1} speed={1.5}>
                                                {/* Phone 1 (Left) - Cae desde arriba */}
                                                <PhonePlaceholder position={[-1.7, -0.2, -0.5]} rotation={[0, 0.4, -0.05]} scale={0.8} delay={0.1} animateFromY={10} screenType="scenarios" />
                                                
                                                {/* Phone 2 (Center - Main) - Sube desde abajo */}
                                                <PhonePlaceholder position={[0, 0, 0.5]} rotation={[0, 0, 0]} scale={0.9} delay={0.2} animateFromY={-10} screenType="speaking" />
                                                
                                                {/* Phone 3 (Right) - Cae desde arriba */}
                                                <PhonePlaceholder position={[1.7, -0.2, -1.0]} rotation={[0, -0.4, 0.05]} scale={0.75} delay={0.3} animateFromY={10} screenType="feedback" />
                                            </Float>
                                        </PresentationControls>
                                        <ContactShadows position={[0, -3.5, 0]} opacity={0.4} scale={20} blur={2} far={4.5} />
                                </React.Suspense>
                            </Canvas>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* FEATURES SECTION */}
            <section ref={featuresRef} className="py-24 px-6 md:px-16 bg-white relative z-10">
                <div className="max-w-7xl mx-auto">
                    <div className="grid md:grid-cols-4 gap-8">
                        {[
                            ['🎤', 'Record Answers', 'Answer questions orally.'],
                            ['🤖', 'Corrections', 'Grammar & vocab feedback.'],
                            ['🔊', 'Pronunciation', 'Real-time analysis.'],
                            ['✨', 'Natural English', 'Sound more fluent.']
                        ].map((item, i) => (
                            <motion.div 
                                key={i} 
                                initial={{ opacity: 0, scale: 0.9 }}
                                whileInView={{ opacity: 1, scale: 1 }}
                                viewport={{ once: true, amount: 0.2 }}
                                transition={{ duration: 0.8, delay: i * 0.1, type: "spring", bounce: 0.4 }}
                                className="feature-card bg-white/40 backdrop-blur-2xl rounded-3xl p-8 border border-white/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-xl hover:bg-white/60 transition-all duration-300 ease-out hover:-translate-y-2 group"
                            >
                                <div className="text-5xl mb-6 transform group-hover:scale-110 transition-transform duration-300">{item[0]}</div>
                                <h3 className="text-xl font-black mb-3 text-[#1d1d1d]">{item[1]}</h3>
                                <p className="text-gray-600 leading-relaxed text-sm">{item[2]}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* MÓDULO DE CURSOS DISPONIBLES */}
            {courses.length > 0 && (
                <section className="w-full py-24 px-6 md:px-16 bg-[#f8f3f6] relative z-10">
                    <div className="max-w-7xl mx-auto">
                        <div className="text-center mb-16">
                            <span className="inline-block bg-[#f8f3f6] text-[#9b59b6] px-4 py-1.5 rounded-full text-xs font-bold tracking-widest mb-4 shadow-sm border border-[#f0dff3] uppercase">
                                <EditableText textKey="hero_courses_badge" defaultText="DISCOVER NEW SKILLS" section="HERO" />
                            </span>
                            <h2 className="text-4xl md:text-5xl font-black text-[#1d1d1d] tracking-tight leading-tight uppercase">
                                <EditableText textKey="hero_courses_title" defaultText="AVAILABLE <span class='text-[#9b59b6]'>COURSES</span>" section="HERO" />
                            </h2>
                            <p className="mt-4 text-gray-500 font-medium max-w-xl mx-auto">
                                <EditableText textKey="hero_courses_subtitle" defaultText="Explore our exclusive learning materials and upgrade your knowledge today." section="HERO" />
                            </p>
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
                            {courses.map((curso, idx) => (
                                <motion.div 
                                    key={idx}
                                    initial={{ opacity: 0, y: 50 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.2 }}
                                    transition={{ duration: 0.6, delay: idx * 0.1 }}
                                    className="bg-white rounded-[35px] overflow-hidden shadow-xl border border-[#f0dff3] hover:shadow-2xl transition-all duration-300 hover:-translate-y-3 flex flex-col group cursor-pointer"
                                    onClick={() => window.location.href = `/product/${curso.id || curso._id}`}
                                >
                                    {curso.imagenes && curso.imagenes.length > 0 ? (
                                        <div className="h-56 overflow-hidden bg-[#f8f3f6] relative shrink-0 border-b border-[#f0dff3]">
                                            <img src={typeof curso.imagenes[0] === 'string' ? curso.imagenes[0] : curso.imagenes[0].url} alt={curso.nombre} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                                            <div className="absolute top-4 left-4">
                                                <span className="bg-white/90 backdrop-blur-sm text-[#9b59b6] text-xs font-black px-3 py-1 rounded-full shadow-sm uppercase tracking-widest">
                                                    {curso.precio ? `$${curso.precio}` : 'FREE'}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="h-48 bg-gradient-to-r from-[#f9f1f7] to-[#efe4f2] relative border-b border-[#f0dff3] flex items-center justify-center group-hover:bg-[#efe4f2] transition-colors">
                                            <span className="bg-white/90 backdrop-blur-sm text-[#9b59b6] text-xs font-black px-3 py-1 rounded-full shadow-sm uppercase tracking-widest absolute top-4 left-4">
                                                {curso.precio ? `$${curso.precio}` : 'FREE'}
                                            </span>
                                        </div>
                                    )}
                                    
                                    <div className="p-8 flex-1 flex flex-col bg-white">
                                        <h3 className="font-black text-2xl text-[#1d1d1d] mb-3 leading-tight group-hover:text-[#9b59b6] transition-colors">{curso.nombre}</h3>
                                        <p className="text-sm text-gray-500 font-medium mb-6 line-clamp-3">{curso.descripcion || "Learn something new."}</p>
                                        
                                        <div className="mt-auto">
                                            <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest border-t border-[#f0dff3] pt-4">
                                                <button className="bg-[#9b59b6] text-white px-5 py-2 rounded-full font-bold shadow hover:bg-[#9d5fb0] transition-colors w-full text-center">
                                                    BUY NOW
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* SCENARIOS GRID (Interactive) */}
            <section ref={scenariosRef} className="px-6 md:px-16 py-24 bg-[#f8f3f6]">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-16">
                        <h2 className="text-4xl md:text-5xl font-black mb-4 text-[#1d1d1d]">
                            <EditableText textKey="hero_scenarios_title" defaultText="SPEAKING SCENARIOS" section="HERO" />
                        </h2>
                        <p className="text-gray-600 text-lg">
                            <EditableText textKey="hero_scenarios_subtitle" defaultText="Real-world English practice for travel. Try it now!" section="HERO" />
                        </p>
                    </div>

                    <div className="grid xl:grid-cols-3 gap-10">
                        {displayTasks.map((task, taskIdx) => {
                            const sentences = Array.isArray(task.expected_text) ? task.expected_text : [task.expected_text];
                            const taskResults = results[task.id] || {};
                            // Take only up to 2 sentences to fit nicely on the home page card
                            const previewSentences = sentences.slice(0, 2);

                            return (
                                <motion.div 
                                    key={task.id || taskIdx} 
                                    initial={{ opacity: 0, y: 50 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.1 }}
                                    transition={{ duration: 0.8, delay: taskIdx * 0.15, ease: "easeOut" }}
                                    className="scenario-card bg-white/60 backdrop-blur-2xl rounded-[35px] overflow-hidden shadow-xl border border-white/50 hover:shadow-2xl hover:bg-white/80 transition-all duration-300 ease-out flex flex-col relative z-10"
                                >
                                    <div className="bg-white/40 backdrop-blur-md p-8 border-b border-white/30">
                                        <div className="flex items-center justify-between mb-6">
                                            <div className="w-16 h-16 rounded-2xl bg-white/80 flex items-center justify-center text-4xl shadow-sm border border-white/60">
                                                {getEmojiForTask(task.title)}
                                            </div>
                                            <div className="bg-[#9b59b6] text-white px-5 py-2 rounded-full font-black text-sm shadow-md">
                                                0{taskIdx + 1}
                                            </div>
                                        </div>
                                        <h3 className="text-2xl font-black leading-tight text-[#1d1d1d]">
                                            {task.title}
                                        </h3>
                                    </div>

                                    <div className="p-8 flex-1 bg-transparent">
                                        <div className="mb-6">
                                            <div className="flex flex-wrap gap-2">
                                                <span className="bg-[#f8f3f6] text-[#9b59b6] px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest">
                                                    PRONUNCIATION
                                                </span>
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            {previewSentences.map((sentence, index) => {
                                                const sentenceResult = taskResults[index];
                                                const isSentenceRecording = isRecording && selectedTask?.id === task.id && recordingSentenceIndex === index;
                                                const isEvaluating = evaluatingSentence?.taskId === task.id && evaluatingSentence?.sentenceIndex === index;

                                                return (
                                                    <div key={index} className="bg-[#f8f3f6] border border-[#f0dff3] rounded-2xl p-5 text-gray-700 transition-all hover:shadow-md">
                                                        <p className="text-[15px] font-medium italic mb-4">
                                                            "{sentence}"
                                                        </p>
                                                        <div className="flex items-center justify-between">
                                                            {isSentenceRecording ? (
                                                                <button onClick={stopRecording} className="px-4 py-2 bg-red-500 text-white rounded-full font-bold animate-pulse shadow-md text-xs flex items-center gap-2">
                                                                    <div className="w-2 h-2 bg-white rounded-full"></div> DETENER
                                                                </button>
                                                            ) : (
                                                                <button onClick={() => { if(String(task.id) !== 'fake1') startRecording(task, index); }} className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm shadow-sm transition-all transform hover:scale-105 ${isRecording || isEvaluating || String(task.id).startsWith('fake') ? 'bg-gray-300 cursor-not-allowed' : 'bg-[#9b59b6] hover:bg-[#9d5fb0]'}`} title="Grabar tu voz" disabled={isRecording || isEvaluating}>
                                                                    🎙️
                                                                </button>
                                                            )}
                                                        </div>

                                                        <AnimatePresence>
                                                            {isEvaluating && (
                                                                <motion.div 
                                                                    initial={{ opacity: 0, height: 0 }} 
                                                                    animate={{ opacity: 1, height: 'auto' }} 
                                                                    exit={{ opacity: 0, height: 0 }}
                                                                    className="mt-4 pt-4 border-t border-[#f0dff3] flex flex-col items-center justify-center overflow-hidden"
                                                                >
                                                                    <div className="flex space-x-2 my-2">
                                                                        <motion.div animate={{ y: [-5, 5, -5] }} transition={{ repeat: Infinity, duration: 0.8 }} className="w-2.5 h-2.5 bg-[#9b59b6] rounded-full shadow-[0_0_8px_#9b59b6]" />
                                                                        <motion.div animate={{ y: [-5, 5, -5] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.2 }} className="w-2.5 h-2.5 bg-[#9b59b6] rounded-full shadow-[0_0_8px_#9b59b6]" />
                                                                        <motion.div animate={{ y: [-5, 5, -5] }} transition={{ repeat: Infinity, duration: 0.8, delay: 0.4 }} className="w-2.5 h-2.5 bg-[#9b59b6] rounded-full shadow-[0_0_8px_#9b59b6]" />
                                                                    </div>
                                                                    <p className="text-xs text-[#9b59b6] font-black uppercase tracking-widest mt-1">ANALIZANDO CON IA...</p>
                                                                </motion.div>
                                                            )}
                                                        </AnimatePresence>

                                                        <AnimatePresence>
                                                            {sentenceResult && !isEvaluating && (
                                                                <motion.div
                                                                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                    transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                                                                    className="mt-4 pt-4 border-t border-[#f1e4f5] overflow-hidden"
                                                                >
                                                                    <div className="flex items-center justify-between mb-3">
                                                                        <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Puntuación</span>
                                                                        <div className="relative">
                                                                            <motion.span 
                                                                                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }}
                                                                                className={`text-2xl font-black ${sentenceResult.evaluation.score >= 80 ? 'text-green-500 drop-shadow-[0_0_5px_rgba(34,197,94,0.4)]' : sentenceResult.evaluation.score >= 50 ? 'text-yellow-500 drop-shadow-[0_0_5px_rgba(234,179,8,0.4)]' : 'text-red-500 drop-shadow-[0_0_5px_rgba(239,68,68,0.4)]'}`}
                                                                            >
                                                                                {sentenceResult.evaluation.score}%
                                                                            </motion.span>
                                                                        </div>
                                                                    </div>
                                                                    
                                                                    {sentenceResult.evaluation.errors?.length > 0 ? (
                                                                        <div className="bg-white rounded-xl p-3 border border-red-100 shadow-sm">
                                                                            <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-2 flex items-center gap-1">
                                                                                <span className="text-red-400">⚠️</span> OPORTUNIDAD DE MEJORA
                                                                            </p>
                                                                            <ul className="space-y-2">
                                                                                {sentenceResult.evaluation.errors.map((err, i) => (
                                                                                    <motion.li initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + (i*0.1) }} key={i} className="text-xs text-gray-600 bg-red-50 p-2 rounded-lg border border-red-50">
                                                                                        <span className="font-bold text-red-500 line-through opacity-80 mr-1">{err.word}</span>
                                                                                        <span className="font-medium text-gray-500">({err.reason === 'omitted' ? 'Omitido' : `Pronunciado como: '${err.reason.replace("mispronounced as ", "").replace(/'/g,"")}'`})</span>
                                                                                    </motion.li>
                                                                                ))}
                                                                            </ul>
                                                                        </div>
                                                                    ) : (
                                                                        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} className="bg-green-50 rounded-xl p-3 border border-green-200 flex items-center gap-2 shadow-sm">
                                                                            <span className="text-xl">🌟</span>
                                                                            <p className="text-[11px] font-black text-green-600 uppercase tracking-widest">¡PRONUNCIACIÓN PERFECTA!</p>
                                                                        </motion.div>
                                                                    )}
                                                                </motion.div>
                                                            )}
                                                        </AnimatePresence>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* DARK FOOTER SECTION */}
            <section className="bg-[#1f1723] text-white px-6 md:px-16 py-24 rounded-t-[50px]">
                <div className="max-w-7xl mx-auto grid md:grid-cols-2 gap-16 items-center">
                    <div>
                        <div className="inline-block bg-[#d7a7e3] text-[#1f1723] px-6 py-2 rounded-full text-xs font-black tracking-widest mb-6">
                            <EditableText textKey="hero_smart_badge" defaultText="POWERED BY AI" section="HERO" />
                        </div>
                        <h2 className="text-4xl md:text-6xl font-black leading-tight mb-8">
                            <EditableText textKey="hero_smart_title" defaultText="SMART FEEDBACK <br /> INTEGRATION" section="HERO" />
                        </h2>
                        <div className="bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-md">
                            <ul className="space-y-4 text-gray-300 font-light">
                                <li className="flex items-center gap-3"><span className="text-[#d7a7e3]">✨</span> <EditableText textKey="hero_smart_item_1" defaultText="OpenWhisper API" section="HERO" /></li>
                                <li className="flex items-center gap-3"><span className="text-[#d7a7e3]">✨</span> <EditableText textKey="hero_smart_item_2" defaultText="Real-time speech-to-text" section="HERO" /></li>
                                <li className="flex items-center gap-3"><span className="text-[#d7a7e3]">✨</span> <EditableText textKey="hero_smart_item_3" defaultText="Grammatical corrections" section="HERO" /></li>
                            </ul>
                        </div>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-[35px] p-8 backdrop-blur-md">
                        <h3 className="text-2xl font-black mb-6 text-[#d7a7e3]">
                            <EditableText textKey="hero_smart_card_title" defaultText="Example Correction" section="HERO" />
                        </h3>
                        <div className="space-y-4">
                            <div className="bg-[#1f1723] rounded-2xl p-5 border border-white/10">
                                <p className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-widest">
                                    <EditableText textKey="hero_smart_you_said_label" defaultText="YOU SAID" section="HERO" />
                                </p>
                                <p className="text-gray-300 italic">
                                    <EditableText textKey="hero_smart_you_said_text" defaultText="“I want go to airport.”" section="HERO" />
                                </p>
                            </div>
                            <div className="bg-[#d7a7e3]/10 rounded-2xl p-5 border border-[#d7a7e3]/30">
                                <p className="text-xs font-bold text-[#d7a7e3] mb-2 uppercase tracking-widest">
                                    <EditableText textKey="hero_smart_correction_label" defaultText="CORRECTION" section="HERO" />
                                </p>
                                <p className="text-white">
                                    <EditableText textKey="hero_smart_correction_text" defaultText="“I want <strong>to</strong> go to <strong>the</strong> airport.”" section="HERO" />
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
};

export default Hero;
