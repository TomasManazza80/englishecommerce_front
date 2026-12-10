<<<<<<< HEAD
import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  FiPlus,
  FiCheck,
  FiRefreshCcw,
  FiClock,
  FiLayers,
  FiImage,
  FiInfo,
  FiPackage,
  FiDollarSign,
  FiList,
  FiTrash2,
  FiChevronDown,
  FiLock,
} from "react-icons/fi";
import IngresoMercaderia from "./cargaMercaderiaMasiva";
import ActualizarStock from "./ActualizarStock";
import ProductReturnTracker from "../productos/devolucionProductos";
import HistorialDevoluciones from "./historial de devoluciones";
import SearchableSelect from "../../../components/SearchableSelect";
import { IKContext, IKUpload } from "imagekitio-react";
/* --- Datos de Referencia --- */
const getTodayDate = () => new Date().toISOString().split("T")[0];
const API_URL = import.meta.env.VITE_API_URL;
const authenticator = async () => {
  try {
    const response = await fetch(`${API_URL}/api/auth/imagekit`);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Request failed with status ${response.status}: ${errorText}`,
      );
    }
    const data = await response.json();
    const { signature, expire, token } = data;
    return { signature, expire, token };
  } catch (error) {
    throw new Error(`Authentication request failed: ${error.message}`);
  }
};
const initialProductState = {
  nombre: "",
  marca: "",
  categoria: "",
  alerta: "5",
  descuento: "0",
  proveedor: "",
  fechaActualizacionPrecio: getTodayDate(),
  ultimaFechaCargoStock: getTodayDate(),
  descripcion: "",
  imagenes: [],
  variantes: [],
};
const initialVariantState = {
  color: "",
  almacenamiento: "",
  aroma: "",
  stock: "",
  costoDeCompra: "",
  precioAlPublico: "",
  precioMayorista: "",
  precioRevendedor: "",
};

/* --- COMPONENTE: CARGA DE PRODUCTOS --- */
const CargaDeProductosContent = () => {
  const [nuevoProducto, setNuevoProducto] = useState(initialProductState);
  const [variantInput, setVariantInput] = useState(initialVariantState);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [proveedores, setProveedores] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fileError, setFileError] = useState("");
  
  // --- UI Stepper State ---
  const [activeStep, setActiveStep] = useState(1);
  const isStep1Complete = () => nuevoProducto.nombre.trim() !== "" && nuevoProducto.categoria !== "";
  const isStep2Complete = () => nuevoProducto.variantes.length > 0;

  useEffect(() => {
    fetchProvidersList();
    fetchCategoriesList();
  }, []);
  const fetchProvidersList = async () => {
    try {
      const res = await axios.get(`${API_URL}/providers`);
      if (Array.isArray(res.data)) {
        setProveedores(res.data.map((p) => p.nombre));
      }
    } catch (error) {
      console.error("ERROR_FETCH_PROVIDERS", error);
    }
  };
  const fetchCategoriesList = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/categories`);
      if (Array.isArray(res.data)) {
        setCategorias(res.data);
      }
    } catch (error) {
      console.error("ERROR_FETCH_CATEGORIES", error);
      /* No bloqueamos la UI si falla, el usuario puede agregar una nueva */
    }
  };
  const handleAddCategory = async () => {
    const trimmedCategory = newCategoryInput.trim();
    if (!trimmedCategory) return;
    setIsAddingCategory(true);
    try {
      const response = await axios.post(`${API_URL}/api/categories`, {
        nombre: trimmedCategory,
      });
      await fetchCategoriesList();
      // Re-sincroniza la lista completa
      setNuevoProducto((prev) => ({
        ...prev,
        categoria: response.data.categoryName,
      }));
      setNewCategoryInput("");
    } catch (error) {
      console.error("ERROR_ADD_CATEGORY", error);
      if (error.response && error.response.status === 409) {
        const existingCategory = error.response.data.category;
        setNuevoProducto((prev) => ({
          ...prev,
          categoria: existingCategory.categoryName,
        }));
        setNewCategoryInput("");
        alert("SISTEMA: La categoría ya existe, se ha seleccionado.");
      } else {
        alert("SISTEMA: Error al agregar la categoría.");
      }
    } finally {
      setIsAddingCategory(false);
    }
  };
  const handleDeleteCategory = async () => {
    const categoryName = nuevoProducto.categoria;
    if (!categoryName) {
      alert("SISTEMA: Por favor, seleccione una categoría para eliminar.");
      return;
    }
    const categoryToDelete = categorias.find(
      (cat) => cat.categoryName === categoryName,
    );
    if (!categoryToDelete) {
      alert(
        "SISTEMA: La categoría seleccionada no es válida o ya fue eliminada.",
      );
      return;
    }
    if (
      window.confirm(
        `¿Está seguro que desea eliminar la categoría "${categoryName}"? Esta acción no se puede deshacer.`,
      )
    ) {
      setIsDeletingCategory(true);
      try {
        await axios.delete(
          `${API_URL}/api/categories/${categoryToDelete.categoryId}`,
        );
        // Activamos animación de éxito
        setDeleteSuccess(true);
        setNuevoProducto((prev) => ({ ...prev, categoria: "" }));
        await fetchCategoriesList();
        // Reseteamos el estado después de 2 segundos
        setTimeout(() => setDeleteSuccess(false), 2000);
      } catch (error) {
        console.error("ERROR_DELETE_CATEGORY", error);
        alert(
          error.response?.data?.message ||
            "SISTEMA: Error al eliminar la categoría. Es posible que esté en uso por algún producto.",
        );
      } finally {
        setIsDeletingCategory(false);
      }
    }
  };
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setNuevoProducto((prev) => ({ ...prev, [name]: value }));
  };
  const onError = (err) => {
    console.error("Error", err);
    alert("SISTEMA: Error al subir imágenes a la nube.");
    setLoading(false);
    setUploadProgress(0);
  };
  const onSuccess = (res) => {
    setNuevoProducto((prev) => ({
      ...prev,
      imagenes: [...prev.imagenes, res.url],
    }));
    setLoading(false);
    setUploadProgress(0);
  };
  const handleRemoveImage = (indexToRemove) => {
    setNuevoProducto((prev) => ({
      ...prev,
      imagenes: prev.imagenes.filter((_, index) => index !== indexToRemove),
    }));
  };
  const onUploadStart = (evt) => {
    setFileError("");
    const file = evt.target.files[0];
    if (file && !file.type.startsWith("image/")) {
      setFileError(
        "SISTEMA: El archivo seleccionado no es una imagen válida (JPG, PNG, WEBP, etc.).",
      );
      setLoading(false);
      return;
    }
    setLoading(true);
    setUploadProgress(50);
  };
  const preventInvalidNumbers = (e) => {
    if (["-", "+", "e", "E"].includes(e.key)) {
      e.preventDefault();
    }
  };
  const handleGuardarProducto = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...nuevoProducto, origenDeVenta: "admin" }),
      });
      if (response.ok) {
        alert(
          `SISTEMA: Producto "${nuevoProducto.nombre || "Sin nombre"}" indexado con éxito.`,
        );
        setNuevoProducto(initialProductState);
        setErrorMsg("");
      } else {
        const errorData = await response.json().catch(() => ({}));
        setErrorMsg(
          errorData.message || "ERROR: No se pudo crear el producto.",
        );
      }
    } catch (error) {
      console.error(error);
      setErrorMsg("ERROR: Fallo de conexión o del servidor.");
    } finally {
      setLoading(false);
    }
  };
  /* --- LÓGICA DE VARIANTES --- */
  const handleVariantChange = (e) => {
    const { name, value } = e.target;
    setVariantInput((prev) => ({ ...prev, [name]: value }));
  };
  const addVariant = () => {
    setNuevoProducto((prev) => {
      const variantToAdd = {
        ...variantInput,
        color: variantInput.color || "Unico",
        almacenamiento: variantInput.almacenamiento || "Unico",
        stock: Number(variantInput.stock),
        costoDeCompra: Number(variantInput.costoDeCompra),
        precioAlPublico: Number(variantInput.precioAlPublico),
        precioMayorista: Number(variantInput.precioMayorista),
        precioRevendedor: Number(variantInput.precioRevendedor),
      };
      const updatedVariantes = [...prev.variantes, variantToAdd];
      return { ...prev, variantes: updatedVariantes };
    });
    setVariantInput(initialVariantState);
  };
  const removeVariant = (index) => {
    setNuevoProducto((prev) => {
      const updatedVariantes = prev.variantes.filter((_, i) => i !== index);
      return { ...prev, variantes: updatedVariantes };
    });
  };
  /* --- ESTILOS SAAS --- */
  const inputStyle =
    "w-full bg-white border border-gray-200 rounded-xl p-2.5 px-4 text-gray-900 text-sm focus:border-[#0A58CA] focus:ring-1 focus:ring-[#0A58CA] outline-none transition-all placeholder:text-gray-400";
  const labelStyle =
    "text-xs font-medium text-gray-700 mb-2 block";
  const sectionTitle =
    "text-sm font-semibold text-gray-900 mb-6 flex items-center";
  return (
    <div className="max-w-6xl mx-auto pb-12">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleGuardarProducto();
        }}
        className="space-y-6"
      >
        {/* I. Identificación Técnica */}
        <div className={`bg-white border ${activeStep === 1 ? 'border-blue-500 shadow-md ring-1 ring-blue-500' : 'border-gray-200 shadow-sm'} rounded-2xl overflow-hidden transition-all duration-300`}>
          <button
            type="button"
            onClick={() => setActiveStep(1)}
            className="w-full bg-slate-50 px-6 py-4 flex items-center justify-between hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${isStep1Complete() && activeStep !== 1 ? 'bg-green-500 text-white' : activeStep === 1 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                {isStep1Complete() && activeStep !== 1 ? <FiCheck /> : "1"}
              </div>
              <h3 className={`text-lg font-semibold ${activeStep === 1 ? 'text-blue-600' : 'text-gray-800'}`}>
                Identificación Principal
              </h3>
            </div>
            <FiChevronDown className={`text-gray-500 transition-transform duration-300 ${activeStep === 1 ? 'rotate-180' : ''}`} />
          </button>
          
          <div className={`transition-all duration-300 overflow-hidden ${activeStep === 1 ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-gray-100">
              <div className="md:col-span-3">
                <label className={labelStyle}>Nombre del Producto</label>
                <input
                  type="text"
                  name="nombre"
                  value={nuevoProducto.nombre}
                  onChange={handleInputChange}
                  className={inputStyle}
                  placeholder="Ej: Vela Aromática Vainilla Francesa"
                  required
                />
              </div>
              <div>
                <label className={labelStyle}>Marca / Línea</label>
                <input
                  type="text"
                  name="marca"
                  value={nuevoProducto.marca}
                  onChange={handleInputChange}
                  className={inputStyle}
                  placeholder="Ej: Lu Home"
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelStyle}>Categoría</label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 flex gap-2">
                    <select
                      name="categoria"
                      value={nuevoProducto.categoria}
                      onChange={handleInputChange}
                      className={inputStyle}
                    >
                      <option value="">Seleccionar...</option>
                      {categorias.map((cat) => (
                        <option key={cat.categoryId} value={cat.categoryName}>
                          {cat.categoryName}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleDeleteCategory}
                      disabled={isDeletingCategory || (!nuevoProducto.categoria && !deleteSuccess) || deleteSuccess}
                      className={`px-4 rounded-xl transition-all duration-300 flex items-center justify-center shadow-sm ${deleteSuccess ? "bg-green-100 text-green-600 border border-green-200" : "bg-white border border-gray-200 text-gray-500 hover:text-red-500 hover:border-red-200 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"}`}
                      title="Eliminar categoría seleccionada"
                    >
                      {isDeletingCategory ? "..." : deleteSuccess ? <FiCheck size={18} /> : <FiTrash2 size={18} />}
                    </button>
                  </div>
                  <div className="flex-1 flex gap-2">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      className={inputStyle}
                      placeholder="O crear nueva..."
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCategory();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      disabled={isAddingCategory || !newCategoryInput.trim()}
                      className="px-4 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                      title="Añadir categoría"
                    >
                      {isAddingCategory ? "..." : <FiPlus size={20} />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="md:col-span-3 flex justify-end mt-4 pt-4 border-t border-gray-100">
                <button 
                  type="button" 
                  onClick={() => setActiveStep(2)}
                  className="bg-blue-600 text-white rounded-full px-6 py-2.5 hover:bg-blue-700 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Siguiente Paso <FiCheck />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* II. Configuración de Variantes */}
        <div className={`bg-white border ${activeStep === 2 ? 'border-blue-500 shadow-md ring-1 ring-blue-500' : 'border-gray-200 shadow-sm'} rounded-2xl overflow-hidden transition-all duration-300`}>
          <button
            type="button"
            onClick={() => setActiveStep(2)}
            className="w-full bg-slate-50 px-6 py-4 flex items-center justify-between hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${isStep2Complete() && activeStep !== 2 ? 'bg-green-500 text-white' : activeStep === 2 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                {isStep2Complete() && activeStep !== 2 ? <FiCheck /> : "2"}
              </div>
              <h3 className={`text-lg font-semibold ${activeStep === 2 ? 'text-blue-600' : 'text-gray-800'}`}>
                Variantes y Precios
              </h3>
            </div>
            <FiChevronDown className={`text-gray-500 transition-transform duration-300 ${activeStep === 2 ? 'rotate-180' : ''}`} />
          </button>
          
          <div className={`transition-all duration-300 overflow-hidden ${activeStep === 2 ? 'max-h-[3000px] opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="p-6 md:p-8 border-t border-gray-100">
              <div className="bg-slate-50 rounded-2xl p-6 border border-gray-200 mb-8 shadow-sm">
                <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider mb-4 border-b border-gray-200 pb-2">
                  Añadir Nueva Variante
                </h4>
                <div className="space-y-6">
                  {/* Fila 1: Atributos */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className={labelStyle}>Color / Aspecto</label>
                      <div className={`${inputStyle} flex items-center gap-3 p-1.5`}>
                        <div className="relative w-8 h-8 rounded-lg overflow-hidden flex-shrink-0 shadow-sm border border-gray-200">
                          <input
                            type="color"
                            value={variantInput.color && variantInput.color.startsWith('#') ? variantInput.color : "#000000"}
                            onChange={(e) => setVariantInput((prev) => ({ ...prev, color: e.target.value }))}
                            className="absolute -top-2 -left-2 w-12 h-12 cursor-pointer"
                          />
                        </div>
                        <input
                          type="text"
                          value={variantInput.color || ""}
                          onChange={(e) => setVariantInput((prev) => ({ ...prev, color: e.target.value }))}
                          placeholder="Ej: Blanco, Hexadecimal"
                          className="flex-1 bg-transparent border-none focus:outline-none text-[13px] text-gray-900 placeholder-gray-400"
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelStyle}>Tamaño / Capacidad</label>
                      <input
                        type="text"
                        name="almacenamiento"
                        placeholder="Ej: 250ml / Grande"
                        value={variantInput.almacenamiento}
                        onChange={handleVariantChange}
                        className={inputStyle}
                      />
                    </div>
                    <div>
                      <label className={labelStyle}>Aroma / Fragancia</label>
                      <input
                        type="text"
                        name="aroma"
                        placeholder="Ej: Lavanda y Miel"
                        value={variantInput.aroma || ""}
                        onChange={handleVariantChange}
                        className={inputStyle}
                      />
                    </div>
                  </div>

                  {/* Fila 2: Inventario y Costos */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                    <div>
                      <label className={labelStyle}>Stock Inicial</label>
                      <input
                        type="number"
                        name="stock"
                        placeholder="0"
                        value={variantInput.stock}
                        onChange={handleVariantChange}
                        onKeyDown={preventInvalidNumbers}
                        min="0"
                        className={inputStyle}
                      />
                    </div>
                    <div>
                      <label className={labelStyle}>Costo de Producción/Compra</label>
                      <div className="relative">
                        <FiDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="number"
                          name="costoDeCompra"
                          placeholder="0.00"
                          value={variantInput.costoDeCompra}
                          onChange={handleVariantChange}
                          onKeyDown={preventInvalidNumbers}
                          min="0"
                          className={`${inputStyle} pl-10`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Fila 3: Precios de Venta */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                      <label className={labelStyle}>Precio Público</label>
                      <div className="relative">
                        <FiDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="number"
                          name="precioAlPublico"
                          placeholder="0.00"
                          value={variantInput.precioAlPublico}
                          onChange={handleVariantChange}
                          onKeyDown={preventInvalidNumbers}
                          min="0"
                          className={`${inputStyle} pl-10 border-blue-200 focus:ring-blue-500`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelStyle}>Precio Mayorista</label>
                      <div className="relative">
                        <FiDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="number"
                          name="precioMayorista"
                          placeholder="0.00"
                          value={variantInput.precioMayorista}
                          onChange={handleVariantChange}
                          onKeyDown={preventInvalidNumbers}
                          min="0"
                          className={`${inputStyle} pl-10`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelStyle}>Precio Revendedor</label>
                      <div className="relative">
                        <FiDollarSign className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="number"
                          name="precioRevendedor"
                          placeholder="0.00"
                          value={variantInput.precioRevendedor}
                          onChange={handleVariantChange}
                          onKeyDown={preventInvalidNumbers}
                          min="0"
                          className={`${inputStyle} pl-10`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={addVariant}
                      className="w-full py-3.5 bg-blue-50 border border-blue-200 text-blue-700 font-bold text-sm rounded-xl hover:bg-blue-100 hover:border-blue-300 transition-all shadow-sm flex items-center justify-center gap-2"
                    >
                      <FiList size={18} /> Añadir Variante al Lote
                    </button>
                  </div>
                </div>
              </div>

              {/* Lista de Variantes Agregadas */}
              {nuevoProducto.variantes.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4 px-2">
                    Variantes en Lote ({nuevoProducto.variantes.length})
                  </h4>
                  <div className="space-y-3">
                    {nuevoProducto.variantes.map((v, i) => (
                      <div
                        key={i}
                        className="group flex flex-col md:flex-row items-start md:items-center justify-between bg-white p-4 border border-gray-200 rounded-xl shadow-sm hover:shadow-md hover:border-blue-300 transition-all gap-4"
                      >
                        <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm w-full">
                          <div className="flex items-center gap-3 col-span-2 md:col-span-1">
                            <div
                              className="w-8 h-8 rounded-full border border-gray-200 shadow-inner flex-shrink-0"
                              style={{ backgroundColor: v.color }}
                            ></div>
                            <div>
                              <p className="font-bold text-gray-900 leading-tight">{v.color}</p>
                              <p className="text-xs text-gray-500">{v.almacenamiento}</p>
                              {v.aroma && <p className="text-xs text-blue-600 font-medium">{v.aroma}</p>}
                            </div>
                          </div>
                          <div className="flex flex-col justify-center">
                            <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">Stock</span>
                            <span className="font-semibold text-gray-800">{v.stock} uds</span>
                          </div>
                          <div className="flex flex-col justify-center">
                            <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">Costo</span>
                            <span className="font-semibold text-gray-800">${v.costoDeCompra}</span>
                          </div>
                          <div className="flex flex-col justify-center">
                            <span className="text-xs text-gray-400 font-medium uppercase tracking-wider">Público</span>
                            <span className="font-bold text-green-600">${v.precioAlPublico}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeVariant(i)}
                          className="p-3 bg-red-50 text-red-500 rounded-lg opacity-0 group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white flex-shrink-0 self-end md:self-auto"
                          title="Eliminar variante"
                        >
                          <FiTrash2 size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="flex justify-between items-center mt-8 pt-6 border-t border-gray-100">
                <button 
                  type="button" 
                  onClick={() => setActiveStep(1)}
                  className="bg-white border border-gray-200 text-gray-700 rounded-full px-5 py-2 hover:bg-gray-50 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Atrás
                </button>
                <button 
                  type="button" 
                  onClick={() => setActiveStep(3)}
                  className="bg-blue-600 text-white rounded-full px-6 py-2.5 hover:bg-blue-700 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Siguiente Paso <FiCheck />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* III. Existencias y Detalles */}
        <div className={`bg-white border ${activeStep === 3 ? 'border-blue-500 shadow-md ring-1 ring-blue-500' : 'border-gray-200 shadow-sm'} rounded-2xl overflow-hidden transition-all duration-300`}>
          <button
            type="button"
            onClick={() => setActiveStep(3)}
            className="w-full bg-slate-50 px-6 py-4 flex items-center justify-between hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${activeStep > 3 ? 'bg-green-500 text-white' : activeStep === 3 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                {activeStep > 3 ? <FiCheck /> : "3"}
              </div>
              <h3 className={`text-lg font-semibold ${activeStep === 3 ? 'text-blue-600' : 'text-gray-800'}`}>
                Inventario, Detalles y Logística
              </h3>
            </div>
            <FiChevronDown className={`text-gray-500 transition-transform duration-300 ${activeStep === 3 ? 'rotate-180' : ''}`} />
          </button>
          
          <div className={`transition-all duration-300 overflow-hidden ${activeStep === 3 ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="p-6 md:p-8 border-t border-gray-100">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                <div>
                  <label className={labelStyle}>Unidades Totales</label>
                  <input
                    type="number"
                    value={nuevoProducto.variantes.reduce((acc, v) => acc + (Number(v.stock) || 0), 0)}
                    readOnly
                    className={`${inputStyle} bg-slate-100 font-bold text-gray-900 border-dashed cursor-not-allowed`}
                  />
                  <span className="text-[10px] text-gray-500 font-medium block mt-1">
                    * Auto-calculado por variantes
                  </span>
                </div>
                <div>
                  <label className={labelStyle}>Alerta Stock Mínimo</label>
                  <input
                    type="number"
                    name="alerta"
                    value={nuevoProducto.alerta}
                    onChange={handleInputChange}
                    onKeyDown={preventInvalidNumbers}
                    min="0"
                    className={inputStyle}
                  />
                </div>
                <div>
                  <label className={labelStyle}>Descuento General (%)</label>
                  <input
                    type="number"
                    name="descuento"
                    placeholder="Ej: 10, 20"
                    value={nuevoProducto.descuento}
                    onChange={handleInputChange}
                    onKeyDown={preventInvalidNumbers}
                    min="0"
                    max="100"
                    className={inputStyle}
                  />
                </div>
                <div className="relative z-20">
                  <SearchableSelect
                    label="Proveedor / Origen"
                    options={proveedores}
                    value={nuevoProducto.proveedor}
                    onChange={(val) => setNuevoProducto({ ...nuevoProducto, proveedor: val })}
                    styles={{ label: labelStyle, input: inputStyle }}
                    placeholder="Buscar proveedor..."
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className={labelStyle}>Fecha Act. Precio</label>
                      <div className="relative">
                        <FiClock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="date"
                          name="fechaActualizacionPrecio"
                          value={nuevoProducto.fechaActualizacionPrecio}
                          onChange={handleInputChange}
                          className={`${inputStyle} pl-10 text-sm`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelStyle}>Fecha Últ. Ingreso</label>
                      <div className="relative">
                        <FiClock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="date"
                          name="ultimaFechaCargoStock"
                          value={nuevoProducto.ultimaFechaCargoStock}
                          onChange={handleInputChange}
                          className={`${inputStyle} pl-10 text-sm`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
                <div>
                  <label className={labelStyle}>Descripción del Producto</label>
                  <textarea
                    name="descripcion"
                    value={nuevoProducto.descripcion}
                    onChange={handleInputChange}
                    rows="4"
                    className={`${inputStyle} resize-none normal-case`}
                    placeholder="Escribe aquí los detalles del producto, notas aromáticas, recomendaciones de uso..."
                  />
                </div>
              </div>
              
              <div className="flex justify-between items-center mt-8 pt-6 border-t border-gray-100">
                <button 
                  type="button" 
                  onClick={() => setActiveStep(2)}
                  className="bg-white border border-gray-200 text-gray-700 rounded-full px-5 py-2 hover:bg-gray-50 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Atrás
                </button>
                <button 
                  type="button" 
                  onClick={() => setActiveStep(4)}
                  className="bg-blue-600 text-white rounded-full px-6 py-2.5 hover:bg-blue-700 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Siguiente Paso <FiCheck />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* IV. Galería de Imágenes */}
        <div className={`bg-white border ${activeStep === 4 ? 'border-blue-500 shadow-md ring-1 ring-blue-500' : 'border-gray-200 shadow-sm'} rounded-2xl overflow-hidden transition-all duration-300`}>
          <button
            type="button"
            onClick={() => setActiveStep(4)}
            className="w-full bg-slate-50 px-6 py-4 flex items-center justify-between hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${nuevoProducto.imagenes.length > 0 ? 'bg-green-500 text-white' : activeStep === 4 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                {nuevoProducto.imagenes.length > 0 ? <FiCheck /> : "4"}
              </div>
              <h3 className={`text-lg font-semibold ${activeStep === 4 ? 'text-blue-600' : 'text-gray-800'}`}>
                Galería Multimedia
              </h3>
            </div>
            <FiChevronDown className={`text-gray-500 transition-transform duration-300 ${activeStep === 4 ? 'rotate-180' : ''}`} />
          </button>
          
          <div className={`transition-all duration-300 overflow-hidden ${activeStep === 4 ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}`}>
            <div className="p-6 md:p-8 border-t border-gray-100">
              <label className={labelStyle}>Archivos Fotográficos (Máx 10)</label>
              <div className="mt-2 w-full border-2 border-dashed border-gray-300 rounded-2xl flex flex-col items-center justify-center p-12 bg-gray-50 hover:bg-blue-50 hover:border-blue-400 transition-all cursor-pointer relative group">
                {loading ? (
                  <div className="flex flex-col items-center">
                    <FiRefreshCcw size={40} className="text-blue-600 animate-spin mb-4" />
                    <div className="w-32 h-2 bg-gray-200 rounded-full mb-3 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-300 rounded-full"
                        style={{ width: `${uploadProgress}%` }}
                      ></div>
                    </div>
                    <span className="text-xs font-bold text-gray-600 uppercase tracking-widest">
                      Subiendo {uploadProgress}%
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="bg-white p-4 rounded-full shadow-sm mb-4 group-hover:scale-110 transition-transform">
                      <FiImage size={32} className="text-blue-500" />
                    </div>
                    <span className="text-base font-semibold text-gray-700 group-hover:text-blue-600">
                      Haz clic aquí para subir imágenes
                    </span>
                    <span className="text-xs text-gray-400 mt-2 font-medium">JPG, PNG, WEBP permitidos</span>
                  </>
                )}
                <IKContext
                  publicKey={import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY}
                  urlEndpoint={import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT}
                  authenticator={authenticator}
                >
                  <IKUpload
                    fileName="product_img"
                    useUniqueFileName={true}
                    folder="/products"
                    multiple={true}
                    onError={onError}
                    onSuccess={onSuccess}
                    onUploadStart={onUploadStart}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    disabled={loading}
                  />
                </IKContext>
                {fileError && (
                  <div className="absolute top-4 right-4 bg-red-100 border border-red-300 text-red-700 text-xs font-bold px-4 py-2 rounded-lg shadow-sm">
                    {fileError}
                  </div>
                )}
              </div>

              {nuevoProducto.imagenes.length > 0 && !loading && (
                <div className="mt-8">
                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">
                    Imágenes Subidas ({nuevoProducto.imagenes.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                    {nuevoProducto.imagenes.map((url, index) => (
                      <div
                        key={index}
                        className="relative aspect-square group rounded-xl overflow-hidden shadow-sm border border-gray-200 bg-white"
                      >
                        <img
                          src={url}
                          alt={`Preview ${index}`}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveImage(index);
                            }}
                            className="p-2 bg-red-500 text-white rounded-full hover:bg-red-600 transform scale-75 group-hover:scale-100 transition-all shadow-lg"
                            title="Eliminar imagen"
                          >
                            <FiTrash2 size={18} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <div className="flex justify-start items-center mt-8 pt-6 border-t border-gray-100">
                <button 
                  type="button" 
                  onClick={() => setActiveStep(3)}
                  className="bg-white border border-gray-200 text-gray-700 rounded-full px-5 py-2 hover:bg-gray-50 transition-all flex items-center gap-2 text-sm font-medium"
                >
                  Atrás
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mensaje de Error Global */}
        {errorMsg && (
          <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 rounded-r-xl text-sm font-medium shadow-sm">
            {errorMsg}
          </div>
        )}

        {/* Acciones Finales Flotantes / Fijadas */}
        <div className="sticky bottom-4 z-40 bg-white/80 backdrop-blur-md border border-gray-200 p-4 rounded-full shadow-lg flex justify-between items-center px-6 py-3">
          <button
            type="button"
            onClick={() => {
               setNuevoProducto(initialProductState);
               setActiveStep(1);
            }}
            className="text-gray-500 hover:text-gray-900 hover:bg-gray-100 rounded-full px-4 py-2 font-medium text-sm transition-all"
          >
            Limpiar Formulario
          </button>
          <button
            type="submit"
            disabled={loading || nuevoProducto.variantes.length === 0}
            className="px-8 py-3 bg-blue-600 text-white font-bold text-sm rounded-full hover:bg-blue-700 hover:shadow-md transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
          >
            {loading ? (
              <div className="flex items-center gap-2">
                <FiRefreshCcw className="animate-spin" /> Procesando...
              </div>
            ) : (
              <>
                <FiCheck className="group-hover:scale-125 transition-transform" size={18} /> 
                {nuevoProducto.variantes.length === 0 ? "Añade al menos 1 variante" : "Publicar Producto"}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
/* --- COMPONENTE PRINCIPAL --- */
const CargaDeProductos = () => {
  const [activeTab, setActiveTab] = useState("carga");
  const getTabClasses = (tabName) =>
    `px-6 py-4 text-sm font-medium transition-all duration-300 flex items-center border-b-2 ${activeTab === tabName ? "text-[#0A58CA] border-[#0A58CA] bg-[#F8FAFC]" : "text-gray-500 border-transparent hover:text-gray-900 hover:bg-gray-50"}`;
  return (
    <div className="min-h-screen bg-[#F4F7FE] text-gray-900 p-4 md:p-12 font-['Inter'] selection:bg-[#0A58CA] selection:text-white max-w-7xl mx-auto">
      {" "}
      {/* Header Principal */}{" "}
      <header className="mb-10">
        {" "}
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
          {" "}
          Gestión de Inventario{" "}
        </h1>{" "}
        <p className="font-medium text-xs text-gray-500 mt-2">
          Control y registro de productos
        </p>{" "}
      </header>{" "}
      {/* Navegación */}{" "}
      <div className="flex border-b border-gray-200 mb-8 overflow-x-auto custom-scrollbar bg-white rounded-t-2xl px-2 pt-2">
        {" "}
        <button
          className={getTabClasses("carga")}
          onClick={() => setActiveTab("carga")}
        >
          {" "}
          <FiPlus className="mr-2" /> Carga Manual{" "}
        </button>{" "}
        <button
          className={getTabClasses("masiva")}
          onClick={() => setActiveTab("masiva")}
        >
          {" "}
          <FiLayers className="mr-2" /> Importación Masiva{" "}
        </button>{" "}
        <button
          className={getTabClasses("actualizar")}
          onClick={() => setActiveTab("actualizar")}
        >
          {" "}
          <FiPackage className="mr-2" /> Actualizar Stock{" "}
        </button>{" "}
        <button
          className={getTabClasses("devolucion")}
          onClick={() => setActiveTab("devolucion")}
        >
          {" "}
          <FiRefreshCcw className="mr-2" /> Devoluciones{" "}
        </button>{" "}
      </div>{" "}
      {/* Contenido */}{" "}
      <div className="transition-opacity duration-500">
        {" "}
        {activeTab === "carga" && <CargaDeProductosContent />}{" "}
        {activeTab === "masiva" && <IngresoMercaderia />}{" "}
        {activeTab === "actualizar" && <ActualizarStock />}{" "}
        {activeTab === "devolucion" && <ProductReturnTracker />}{" "}
        {activeTab === "historial" && <HistorialDevoluciones />}{" "}
      </div>{" "}
    </div>
  );
};
export default CargaDeProductos;
=======
import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import Swal from "sweetalert2";
import {
  FiPlus,
  FiCheck,
  FiCheckCircle,
  FiRefreshCcw,
  FiImage,
  FiTrash2,
  FiEye,
  FiX,
  FiFileText,
  FiMic,
  FiChevronRight,
  FiChevronLeft,
  FiUploadCloud,
  FiCpu,
  FiBookOpen,
  FiUsers,
  FiAward,
  FiEdit3,
  FiVolume2
} from "react-icons/fi";
import { motion, AnimatePresence } from "framer-motion";
import CategoryManager from "../../../components/admin/CategoryManager";
import CoverImageCropModal from "../../../components/admin/CoverImageCropModal";
import FilePermissionSwitches, {
  FilePermissionsSummaryBar
} from "../../../components/admin/FilePermissionSwitches";
import MisCursos from "../../MisCursos/MisCursos";
import {
  getFilePermissions,
  getFilePermissionBadgeMeta,
  withDefaultFilePermissions,
  buildUpdatedFilePermissions
} from "../../../utils/mapPrintPolicy";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3003";
const getTodayDate = () => new Date().toISOString().split("T")[0];

// ── TIPOS DE MATERIAL (PASO 1 OBLIGATORIO) ──
const MATERIAL_TYPES = [
  {
    id: "docentes",
    emoji: "👩‍🏫",
    title: "Para Docentes",
    badge: "Profesores & Metodología",
    description:
      "Planificaciones de clase, presentaciones PowerPoint, guías didácticas en Word/PDF y dinámicas pedagógicas listas para el aula."
  },
  {
    id: "estudiantes",
    emoji: "🎓",
    title: "Para Estudiantes",
    badge: "Alumnos & Práctica IA",
    description:
      "Cursos prácticos con escenarios interactivos de Speaking con IA, vocabulario clave, grabador de voz y material descargable."
  },
  {
    id: "lectura",
    emoji: "📖",
    title: "Material de Lectura",
    badge: "Lectura & Comprensión",
    description:
      "Libros digitales, dossiers PDF/Word, artículos de lectura comprensiva y ejercicios de reflexión y vocabulario en contexto."
  }
];

// ── PLANTILLA DE ESCENARIOS POR DEFECTO (MISMO FORMATO DEL HTML) ──
const DEFAULT_HTML_SCENARIOS = [
  {
    num: "01",
    emoji: "✈️",
    title: "At the Airport",
    topics: ["check-in", "passport control", "delayed flights", "asking for directions"],
    questions: [
      {
        q: "Where are you travelling today? Tell me about your destination and why you chose it.",
        hint: "Use: 'I'm flying to... because...' / 'I've always wanted to visit... because...'",
        vocab: ["boarding pass", "check-in", "departure", "destination", "gate"]
      },
      {
        q: "How many bags are you checking in? Describe the check-in process at an airport.",
        hint: "Structure: how many bags → what you pack → any special items → the check-in process you follow.",
        vocab: ["luggage", "carry-on", "excess baggage", "weight limit", "conveyor belt"]
      },
      {
        q: "What would you do if your flight was delayed by 4 hours? How would you handle it?",
        hint: "Use: 'First, I would... then I'd...' / 'I think the most important thing is...' / 'I'd ask the airline to...'",
        vocab: ["delay", "compensation", "customer service", "voucher", "rebooking"]
      }
    ]
  },
  {
    num: "02",
    emoji: "🏨",
    title: "At the Hotel",
    topics: ["checking in", "requesting services", "solving problems"],
    questions: [
      {
        q: "You are at the hotel reception. Ask for a room with a view and explain your preferences.",
        hint: "Use polite requests: 'Could I possibly have...' / 'I was wondering if...' / 'I'd prefer a room that...'",
        vocab: ["reception", "reservation", "room upgrade", "sea view", "ground floor"]
      },
      {
        q: "The air conditioning in your hotel room isn't working. Role-play complaining politely to reception.",
        hint: "Structure: greet politely → explain the problem calmly → ask for a solution → thank them.",
        vocab: ["complain", "maintenance", "inconvenience", "resolve", "alternative room"]
      },
      {
        q: "How would you ask for a late check-out and negotiate an extra fee? What would you say?",
        hint: "Use: 'I was hoping to...' / 'Would it be possible to...' / 'I understand there may be an extra charge...'",
        vocab: ["check-out", "late fee", "extend", "availability", "concierge"]
      }
    ]
  },
  {
    num: "03",
    emoji: "🍽️",
    title: "In a Restaurant",
    topics: ["ordering food", "making complaints", "recommendations"],
    questions: [
      {
        q: "You are in a restaurant. Order a full meal — starter, main course and dessert. Ask the waiter questions.",
        hint: "Use: 'What do you recommend?' / 'I'll have the...' / 'Could you tell me what's in the...?'",
        vocab: ["starter", "main course", "dessert", "dietary requirement", "allergen"]
      },
      {
        q: "Your food arrived cold and the order was wrong. How would you complain politely to the waiter?",
        hint: "Be polite but firm: 'I'm sorry, but...' / 'I think there might have been a mistake...' / 'Would it be possible to...'",
        vocab: ["complaint", "refund", "replace", "undercooked", "disappointed"]
      },
      {
        q: "Describe your favourite restaurant and recommend it to a friend. What makes it special?",
        hint: "Structure: name + location → atmosphere → best dishes → why you love it → recommendation.",
        vocab: ["atmosphere", "cuisine", "portion", "flavour", "authentic"]
      }
    ]
  }
];

const ENGLISH_LEVELS = [
  { code: "A1", label: "A1 · Principiante (Beginner)", short: "A1 · Principiante" },
  { code: "A2", label: "A2 · Elemental (Elementary)", short: "A2 · Elemental" },
  { code: "A1 / A2", label: "A1 / A2 · Básico Inicial", short: "A1 / A2 · Básico" },
  { code: "B1", label: "B1 · Intermedio (Intermediate)", short: "B1 · Intermedio" },
  { code: "B2", label: "B2 · Intermedio Alto (Upper-Intermediate)", short: "B2 · Intermedio Alto" },
  { code: "B1 / B2", label: "B1 / B2 · Intermedio a Intermedio Alto", short: "B1 / B2 · Intermedio" },
  { code: "C1", label: "C1 · Avanzado (Advanced)", short: "C1 · Avanzado" },
  { code: "C2", label: "C2 · Dominio / Bilingüe (Proficiency)", short: "C2 · Dominio" },
  { code: "Todos los niveles", label: "Todos los niveles (A1 – C2)", short: "Todos los niveles" }
];

const initialProductState = {
  audience: "",
  nombre: "",
  marca: "EnglishBloom Academy",
  categoria: "",
  subcategoria: "B1 / B2 · Intermedio a Intermedio Alto",
  precioInfoproducto: "",
  descripcion: "",
  imagenes: [],
  esInfoproducto: true,
  archivosInfoproducto: [],
  speakingActivities: [],
  fechaActualizacionPrecio: getTodayDate(),
  ultimaFechaCargoStock: getTodayDate(),
  color: "#0f172a"
};

const detectFileMetadata = (fileName = "", mime = "") => {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (["ppt", "pptx"].includes(ext) || mime.includes("presentation") || mime.includes("powerpoint")) {
    return {
      badge: "POWERPOINT",
      badgeColor: "bg-[#FFF1EB] text-[#F36B2B] border-[#FDE0D3]",
      icon: "📊",
      fileType: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    };
  }
  if (["doc", "docx"].includes(ext) || mime.includes("word")) {
    return {
      badge: "WORD",
      badgeColor: "bg-[#F3F2EE] text-neutral-700 border-[#ECECE6]",
      icon: "📝",
      fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    };
  }
  if (ext === "pdf" || mime.includes("pdf")) {
    return {
      badge: "PDF",
      badgeColor: "bg-red-50 text-red-700 border-red-200",
      icon: "📄",
      fileType: "application/pdf"
    };
  }
  if (["mp4", "webm", "mov"].includes(ext) || mime.includes("video")) {
    return {
      badge: "VIDEO",
      badgeColor: "bg-[#F3F2EE] text-neutral-700 border-[#ECECE6]",
      icon: "🎬",
      fileType: "video/mp4"
    };
  }
  if (["mp3", "wav", "ogg"].includes(ext) || mime.includes("audio")) {
    return {
      badge: "AUDIO",
      badgeColor: "bg-[#EDF9F0] text-[#29974D] border-[#DCF3E3]",
      icon: "🎧",
      fileType: "audio/mp3"
    };
  }
  if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext) || mime.startsWith("image/")) {
    return {
      badge: "IMAGEN",
      badgeColor: "bg-sky-50 text-sky-700 border-sky-200",
      icon: "🗺️",
      fileType: mime || `image/${ext === "jpg" ? "jpeg" : ext || "png"}`
    };
  }
  return {
    badge: ext ? ext.toUpperCase() : "ARCHIVO",
    badgeColor: "bg-[#F3F2EE] text-neutral-700 border-[#ECECE6]",
    icon: "📁",
    fileType: mime || "application/octet-stream"
  };
};

const uploadFileToCloud = async (file, folder = "/products/materials") => {
  try {
    const authRes = await fetch(`${API_URL}/api/auth/imagekit`);
    if (authRes.ok) {
      const authData = await authRes.json();
      const ikPublicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY || authData.publicKey;
      if (ikPublicKey && authData.signature && authData.token) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("publicKey", ikPublicKey);
        formData.append("signature", authData.signature);
        formData.append("expire", authData.expire);
        formData.append("token", authData.token);
        formData.append("fileName", file.name);
        formData.append("folder", folder);

        const uploadRes = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
          method: "POST",
          body: formData
        });
        if (uploadRes.ok) {
          const data = await uploadRes.json();
          if (data?.url) return data.url;
        }
      }
    }
  } catch (err) {
    console.warn("ImageKit upload fallback backend:", err);
  }

  try {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("folder", folder);
    const r = await fetch(`${API_URL}/api/auth/imagekit/upload`, { method: "POST", body: fd });
    if (r.ok) {
      const d = await r.json();
      if (d?.url) return d.url;
    }
  } catch (err) {
    console.warn("Backend upload falló:", err.message);
  }

  if (file.size <= 3 * 1024 * 1024) {
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
    });
  }
  return URL.createObjectURL(file);
};

// ── MODAL DE VISTA PREVIA DEL ALUMNO (MISMO CONTENIDO DE PRODUCT DETAIL / VENTAS) ──
const CourseInteractivePreviewModal = ({ producto, onClose }) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [activeModule, setActiveModule] = useState(0);
  const [activeFaq, setActiveFaq] = useState(null);

  if (!producto) return null;

  const getPrice = () => {
    if (producto.precioInfoproducto !== undefined && producto.precioInfoproducto !== "" && !isNaN(Number(producto.precioInfoproducto))) {
      return Number(producto.precioInfoproducto);
    }
    if (producto.precioAlPublico !== undefined && producto.precioAlPublico !== "" && !isNaN(Number(producto.precioAlPublico))) {
      return Number(producto.precioAlPublico);
    }
    const vPrice = producto.variantes?.[0]?.precioAlPublico;
    if (vPrice !== undefined && vPrice !== null && !isNaN(Number(vPrice)) && Number(vPrice) > 0) {
      return Number(vPrice);
    }
    if (producto.precioVenta && Number(producto.precioVenta) > 0) return Number(producto.precioVenta);
    if (producto.precio && Number(producto.precio) > 0) return Number(producto.precio);
    return 0;
  };

  const coursePrice = getPrice();
  const originalPrice = coursePrice > 0 ? Math.round(coursePrice * 1.5) : 0;

  const getCourseImage = () => {
    if (!producto?.imagenes || producto.imagenes.length === 0) {
      return "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1000";
    }
    const firstImg = producto.imagenes[0];
    if (typeof firstImg === "string") return firstImg;
    return firstImg?.url || "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1000";
  };

  const getAudioDemoText = () => {
    if (producto?.speakingActivities?.[0]?.questions?.[0]?.q) {
      return producto.speakingActivities[0].questions[0].q;
    }
    if (producto?.speakingActivities?.[0]?.prompt) {
      return producto.speakingActivities[0].prompt;
    }
    return `Welcome to ${producto?.nombre || "EnglishBloom"}. Practice your spoken English with instant acoustic feedback.`;
  };

  const handlePlayAudioDemo = () => {
    if ("speechSynthesis" in window) {
      if (isPlayingAudio) {
        window.speechSynthesis.cancel();
        setIsPlayingAudio(false);
      } else {
        const utterance = new SpeechSynthesisUtterance(getAudioDemoText());
        utterance.lang = "en-US";
        utterance.rate = 0.95;
        utterance.onend = () => setIsPlayingAudio(false);
        utterance.onerror = () => setIsPlayingAudio(false);
        setIsPlayingAudio(true);
        window.speechSynthesis.speak(utterance);
      }
    } else {
      setIsPlayingAudio(!isPlayingAudio);
    }
  };

  const getDynamicSyllabus = () => {
    const list = [];

    if (Array.isArray(producto?.speakingActivities) && producto.speakingActivities.length > 0) {
      producto.speakingActivities.forEach((act, idx) => {
        const firstQ = act?.questions?.[0]?.q || act?.prompt;
        list.push({
          num: String(list.length + 1).padStart(2, "0"),
          title: act.title || `Práctica Conversacional ${idx + 1}`,
          duration: `Nivel ${act.level || producto.subcategoria || "General"} • Laboratorio Oral con IA`,
          content: firstQ || "Simulación oral interactiva con análisis fonético y retroalimentación inmediata.",
          tags: ["Speaking IA", act.level ? `Nivel ${act.level}` : "Conversación", "Análisis Fonético"]
        });
      });
    }

    if (Array.isArray(producto?.archivosInfoproducto) && producto.archivosInfoproducto.length > 0) {
      producto.archivosInfoproducto.forEach((file, idx) => {
        const fileName = file.name || file.nombre || `Material de Estudio ${idx + 1}`;
        const isVideo = file.fileType?.includes("video") || fileName.toLowerCase().endsWith(".mp4");
        const isAudio = file.fileType?.includes("audio") || fileName.toLowerCase().endsWith(".mp3");
        const isWord = /\.(docx?|rtf)$/i.test(fileName) || String(file.fileType || "").includes("word") || file.badge === "WORD";
        const isPpt = /\.(pptx?)$/i.test(fileName) || String(file.fileType || "").includes("presentation") || file.badge === "POWERPOINT";
        const perms = getFilePermissions(file, producto);
        const permMeta = getFilePermissionBadgeMeta(file, producto);
        const accessNote = perms.allowDownload && perms.allowPrint
          ? "Descargable e Imprimible"
          : perms.allowDownload
          ? "Descargable"
          : perms.allowPrint
          ? "Imprimible · Sin Descarga"
          : "Solo Web";

        list.push({
          num: String(list.length + 1).padStart(2, "0"),
          title: fileName,
          duration: isVideo
            ? `Lección en Video HD (${accessNote})`
            : isAudio
            ? `Práctica de Listening Nativo (${accessNote})`
            : isWord
            ? `Documento Word (${accessNote})`
            : isPpt
            ? `Presentación Interactiva (${accessNote})`
            : `Material Digital de Estudio (${accessNote})`,
          content: `Material oficial del curso '${producto?.nombre || "EnglishBloom"}'. Incluye vocabulario práctico, expresiones esenciales y ejercicios guiados.`,
          tags: [
            isVideo ? "Video HD" : isAudio ? "Audio Listening" : isWord ? "Documento Word" : isPpt ? "PowerPoint" : "Documento PDF",
            "Material Oficial",
            perms.viewOnly ? `${permMeta.label} 🔒` : permMeta.label
          ]
        });
      });
    }

    const descLines = (producto?.descripcion || "")
      .split("\n")
      .map((l) => l.replace(/^[-•✅\s]+/, "").trim())
      .filter((l) => l.length > 10);

    if (list.length === 0 && descLines.length > 0) {
      descLines.forEach((line, idx) => {
        list.push({
          num: String(idx + 1).padStart(2, "0"),
          title: line,
          duration: `Módulo ${idx + 1} • Inmersión Práctica`,
          content: `Dominio intensivo de "${line.toLowerCase()}". Explicaciones paso a paso con vocabulario aplicado y evaluación en tiempo real.`,
          tags: ["Vocabulario Esencial", "Inmersión", "Casos Reales"]
        });
      });
    }

    return list.length > 0
      ? list
      : [
          {
            num: "01",
            title: "Fundamentos y Vocabulario Práctico",
            duration: "Módulo Principal • Clases y Simulaciones",
            content: producto?.descripcion || "Desarrollo de fluidez y expresión oral en situaciones de la vida real.",
            tags: ["Speaking", "Fluidez", "Pronunciación"]
          }
        ];
  };

  const syllabusModules = getDynamicSyllabus();

  const parseDescriptionBullets = () => {
    if (!producto?.descripcion) {
      return [
        "Desarrollo de fluidez conversacional en contextos reales",
        "Práctica guiada con tutor inteligente las 24 horas",
        "Corrección fonética y reducción de acento",
        "Material de estudio oficial y certificado"
      ];
    }
    const lines = producto.descripcion
      .split("\n")
      .map((l) => l.replace(/^[-•✅\s]+/, "").trim())
      .filter(Boolean);

    return lines.length > 0 ? lines : [producto.descripcion];
  };

  const descBullets = parseDescriptionBullets();

  const faqs = [
    {
      q: "¿Cómo funciona el feedback fonético de la IA?",
      a: "Nuestro motor analiza el espectro de tu voz comparándolo con hablantes nativos en tiempo real. Te indica si la lengua o los labios fallaron en la articulación del sonido exacto, desglosando la palabra en colores para que corrijas inmediatamente."
    },
    {
      q: "¿Cuánto tiempo necesito dedicar al día?",
      a: "El método está optimizado para personas con poco tiempo: 20 a 30 minutos al día son suficientes para generar memoria muscular y fluidez duradera."
    },
    {
      q: "¿El certificado es válido a nivel internacional?",
      a: "Sí. Al completar los módulos y aprobar la prueba final de conversación, recibes un certificado oficial alineado al Marco Común Europeo de Referencia (CEFR)."
    }
  ];

  return createPortal(
    <div className="fixed inset-0 z-[99999] bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-5 overflow-hidden font-sans">
      <div className="bg-background text-on-surface border border-white/10 rounded-3xl w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden shadow-2xl relative">
        {/* Top Admin Preview Banner */}
        <div className="flex items-center justify-between px-6 py-3.5 bg-surface-container-lowest/95 border-b border-white/10 shrink-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 bg-primary-container text-white text-[11px] font-bold px-3 py-1 rounded-full uppercase tracking-wider shadow-[0_0_15px_rgba(124,58,237,0.4)]">
              <FiEye className="w-3.5 h-3.5" /> Vista Previa de Venta (Product Detail)
            </span>
            <span className="text-xs text-on-surface-variant hidden md:inline truncate">
              Así es exactamente como el alumno verá la página de compra de este curso
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if ("speechSynthesis" in window) window.speechSynthesis.cancel();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface text-xs font-bold border border-white/10 transition-colors"
          >
            <span>Cerrar Vista Previa</span>
            <FiX className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable ProductDetails Replica */}
        <div data-lenis-prevent className="flex-1 overflow-y-auto relative">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-12 pt-6 pb-4">
            <nav className="flex items-center gap-2 text-on-surface-variant text-xs sm:text-sm flex-wrap">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-[16px]">home</span> Inicio
              </span>
              <span className="text-outline">/</span>
              <span>Cursos</span>
              <span className="text-outline">/</span>
              <span className="text-on-surface-variant">{producto?.categoria || "Negocios & Fluidez"}</span>
              <span className="text-outline">/</span>
              <span className="text-primary font-semibold truncate max-w-xs">
                {producto?.nombre || "Curso sin título"}
              </span>
            </nav>
          </div>

          <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-12 pb-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-7 flex flex-col gap-5">
                <div className="inline-flex items-center gap-2 bg-surface-container-high/80 px-4 py-1.5 rounded-full w-fit backdrop-blur-md border border-white/5">
                  <span className="w-2 h-2 rounded-full bg-secondary animate-pulse"></span>
                  <span className="text-xs uppercase tracking-widest text-secondary font-bold">
                    English Bloom Academy • {producto?.categoria || "Edición 2025"}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-on-surface tracking-tight leading-[1.15]">
                  {producto?.nombre || "Curso sin título"}
                </h1>

                <p className="text-base sm:text-lg text-on-surface-variant max-w-2xl leading-relaxed">
                  {producto?.descripcion?.split("\n")[0] ||
                    "Aprende a comunicarte con total seguridad en reuniones ejecutivas, entrevistas internacionales y presentaciones de alto impacto con feedback fonético en milisegundos."}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-surface-container-low p-4 rounded-2xl border border-white/5">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1 text-tertiary">
                      <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                        star
                      </span>
                      <span className="text-xl font-bold text-on-surface">4.9/5</span>
                    </div>
                    <span className="text-xs text-on-surface-variant">840+ valoraciones</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-lg font-bold text-on-surface truncate">
                      {producto?.subcategoria?.split("·")[0]?.trim() || "B1 → C1"}
                    </span>
                    <span className="text-xs text-on-surface-variant">Rango de Nivel</span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xl font-bold text-on-surface">12 Sem.</span>
                    <span className="text-xs text-on-surface-variant">Acceso vitalicio</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5 pt-2">
                  <span className="text-xs uppercase tracking-wider text-secondary font-bold">
                    Objetivos y Contenidos del Curso:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {descBullets.map((bullet, bIdx) => (
                      <div key={bIdx} className="flex items-start gap-2.5 text-on-surface text-sm">
                        <div className="w-6 h-6 rounded-full bg-primary-container/40 flex items-center justify-center text-primary shrink-0 mt-0.5">
                          <span className="material-symbols-outlined text-[16px]">check</span>
                        </div>
                        <span className="leading-snug">{bullet}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-surface-container p-4 rounded-2xl flex items-center justify-between gap-4 flex-wrap mt-2 border border-white/5">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={handlePlayAudioDemo}
                      className="w-10 h-10 rounded-full bg-primary-container text-white flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-[0_0_16px_rgba(124,58,237,0.5)] shrink-0"
                    >
                      <span className="material-symbols-outlined text-[22px]">
                        {isPlayingAudio ? "pause" : "play_arrow"}
                      </span>
                    </button>
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-bold text-on-surface">Escucha una frase clave del curso</span>
                      <span className="text-xs text-on-surface-variant truncate max-w-md italic">
                        "{getAudioDemoText()}"
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 h-6 shrink-0">
                    <span className="text-xs font-bold text-tertiary ml-2">Modelo Acústico Activo</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 relative w-full">
                <div className="bg-surface-container-low rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl border border-white/10 flex flex-col gap-4 sm:gap-5">
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden group bg-surface-container">
                    <img
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      src={getCourseImage()}
                      alt={producto?.nombre}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest/80 via-transparent to-black/30"></div>

                    <button
                      type="button"
                      onClick={handlePlayAudioDemo}
                      className="absolute inset-0 m-auto w-14 h-14 rounded-full bg-white/90 text-on-secondary flex items-center justify-center backdrop-blur-md shadow-xl hover:scale-110 active:scale-95 transition-transform"
                    >
                      <span className="material-symbols-outlined text-[32px] ml-1 text-[#490081]">
                        {isPlayingAudio ? "pause" : "play_arrow"}
                      </span>
                    </button>

                    <div className="absolute bottom-3 inset-x-3 bg-white text-surface-container-lowest p-2.5 rounded-full shadow-xl flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 pl-1 truncate">
                        <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-primary-container shrink-0">
                          <span className="material-symbols-outlined text-[16px] text-primary-container">mic</span>
                        </div>
                        <div className="flex flex-col truncate">
                          <span className="text-[12px] font-bold text-surface-container-lowest leading-tight truncate">
                            {producto?.nombre || "Curso Interactivo"}
                          </span>
                          <span className="text-[10px] text-primary-container font-semibold">
                            {producto?.archivosInfoproducto?.length || 1} material(es) incluidos
                          </span>
                        </div>
                      </div>
                      <span className="bg-surface-container-low text-primary text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 font-bold">
                        Tutor IA Activo
                      </span>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    {coursePrice > 0 ? (
                      <div className="flex items-baseline gap-2">
                        <span className="text-3xl font-extrabold text-on-surface">
                          ${coursePrice.toLocaleString("es-AR")}{" "}
                          <span className="text-sm font-semibold text-on-surface-variant">ARS</span>
                        </span>
                        {originalPrice > coursePrice && (
                          <span className="line-through text-outline text-base">
                            ${originalPrice.toLocaleString("es-AR")} ARS
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl sm:text-3xl font-extrabold text-secondary">
                          Acceso Gratuito
                        </span>
                      </div>
                    )}
                    <span className="bg-primary-container text-white text-xs uppercase px-3 py-1 rounded-full font-bold">
                      {coursePrice > 0 ? "Inscripción Inmediata" : "Acceso Total"}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    <button
                      type="button"
                      className="w-full py-4 px-6 rounded-full bg-gradient-to-r from-primary-container to-inverse-primary text-white font-bold text-sm tracking-wide shadow-[0_0_24px_rgba(124,58,237,0.45)] flex items-center justify-center gap-2 cursor-default"
                    >
                      <span className="material-symbols-outlined text-[20px]">bolt</span>
                      {coursePrice > 0 ? `Inscribirme por $${coursePrice.toLocaleString("es-AR")} ARS` : "Inscribirme Gratis Ahora"}
                    </button>
                  </div>

                  <div className="bg-surface-container p-4 rounded-2xl flex flex-col gap-2 border border-white/5">
                    <span className="text-sm text-on-surface font-semibold">Este curso incluye:</span>
                    <ul className="flex flex-col gap-2 text-xs text-on-surface-variant">
                      <li className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-primary text-[16px]">menu_book</span>
                        <span>{producto?.archivosInfoproducto?.length || 1} material(es) oficial(es) de estudio</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-tertiary text-[16px]">record_voice_over</span>
                        <span>{producto?.speakingActivities?.length || 2} práctica(s) guiada(s) con IA</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-secondary text-[16px]">psychology</span>
                        <span>Tutor IA para resolución de dudas y pronunciación</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="max-w-7xl mx-auto w-full px-6 lg:px-12 py-10 border-t border-white/5 pb-16">
            <div className="flex flex-col gap-6 max-w-4xl">
              <div className="flex flex-col gap-2">
                <span className="text-xs uppercase text-secondary tracking-widest font-bold">
                  Curriculum Completo ({syllabusModules.length} Módulos / Materiales)
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-on-surface">
                  Plan de Estudio Paso a Paso
                </h2>
              </div>

              <div className="flex flex-col gap-3 mt-2">
                {syllabusModules.map((mod, idx) => {
                  const isOpen = activeModule === idx;
                  return (
                    <div key={idx} className="bg-surface-container-low rounded-2xl overflow-hidden border border-white/5">
                      <button
                        type="button"
                        onClick={() => setActiveModule(isOpen ? -1 : idx)}
                        className="w-full p-5 text-left flex items-center justify-between gap-4 font-semibold text-on-surface hover:bg-surface-container-high/40 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <span className="text-2xl font-extrabold text-secondary">{mod.num}</span>
                          <div>
                            <span className="block text-on-surface font-bold text-base sm:text-lg">{mod.title}</span>
                            <span className="text-xs text-on-surface-variant font-normal">{mod.duration}</span>
                          </div>
                        </div>
                        <span className={`material-symbols-outlined transition-transform duration-300 text-on-surface-variant ${isOpen ? "rotate-180 text-primary" : ""}`}>
                          expand_more
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-6 pb-5 pt-1 text-on-surface-variant text-sm flex flex-col gap-3 border-t border-white/5">
                          <p className="leading-relaxed">{mod.content}</p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {mod.tags.map((t, tIdx) => (
                              <span key={tIdx} className="bg-surface-container px-3 py-1 rounded-full text-xs text-on-surface font-medium border border-white/5">
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ── COMPONENTE PRINCIPAL DE CARGA DE CURSOS ──
export default function CargaDeProductos() {
  const [step, setStep] = useState(1);
  const [nuevoProducto, setNuevoProducto] = useState(initialProductState);
  const [categorias, setCategorias] = useState([]);
  const [newCategoryInput, setNewCategoryInput] = useState("");
  const [benefitInput, setBenefitInput] = useState("");
  const [coverUrlInput, setCoverUrlInput] = useState("");

  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverCropState, setCoverCropState] = useState({
    isOpen: false,
    imageSrc: "",
    fileName: "portada.jpg",
    isObjectUrl: false
  });

  const [generatingFromPdf, setGeneratingFromPdf] = useState(false);
  const [pdfGenerationProgress, setPdfGenerationProgress] = useState(0);
  const [scenarioCountToGenerate, setScenarioCountToGenerate] = useState(5);
  const [activeScenarioIdx, setActiveScenarioIdx] = useState(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [lastPdfNameUsed, setLastPdfNameUsed] = useState("");

  const [savingCourse, setSavingCourse] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showPurchasedPreviewModal, setShowPurchasedPreviewModal] = useState(false);

  const pdfAiInputRef = useRef(null);
  const courseFilesInputRef = useRef(null);
  const coverFileInputRef = useRef(null);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/categories`);
      if (Array.isArray(res.data)) setCategorias(res.data);
    } catch (err) {
      console.warn("Could not load categories:", err);
    }
  };

  const handleSelectMaterialType = (typeId) => {
    setNuevoProducto((prev) => ({
      ...prev,
      audience: typeId,
      categoria:
        prev.categoria ||
        (typeId === "docentes"
          ? "Especialización Docente"
          : typeId === "lectura"
          ? "Comprensión Lectora & Club de Lectura"
          : "Speaking & Fluidez con IA")
    }));
  };

  const handleAddCategory = async () => {
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    try {
      const res = await axios.post(`${API_URL}/api/categories`, { nombre: trimmed });
      await fetchCategories();
      setNuevoProducto((prev) => ({ ...prev, categoria: res.data.categoryName || trimmed }));
      setNewCategoryInput("");
    } catch (error) {
      setNuevoProducto((prev) => ({ ...prev, categoria: trimmed }));
      setNewCategoryInput("");
    }
  };

  const handleAddBenefit = () => {
    const val = benefitInput.trim();
    if (!val) return;
    setNuevoProducto((prev) => {
      const lines = prev.descripcion
        ? prev.descripcion.split("\n").filter((l) => l.trim() !== "")
        : [];
      return { ...prev, descripcion: [...lines, val].join("\n") };
    });
    setBenefitInput("");
  };

  const handleRemoveBenefit = (idxToRemove) => {
    setNuevoProducto((prev) => {
      const lines = prev.descripcion
        ? prev.descripcion.split("\n").filter((l) => l.trim() !== "")
        : [];
      return {
        ...prev,
        descripcion: lines.filter((_, i) => i !== idxToRemove).join("\n")
      };
    });
  };

  const closeCoverCropModal = () => {
    if (coverCropState.isObjectUrl && coverCropState.imageSrc) {
      URL.revokeObjectURL(coverCropState.imageSrc);
    }
    setCoverCropState({
      isOpen: false,
      imageSrc: "",
      fileName: "portada.jpg",
      isObjectUrl: false
    });
  };

  const handleUploadCoverImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setCoverCropState({
      isOpen: true,
      imageSrc: objectUrl,
      fileName: file.name || "portada.jpg",
      isObjectUrl: true
    });
    e.target.value = null;
  };

  const handleConfirmCoverCrop = async (croppedFile) => {
    setUploadingCover(true);
    try {
      const url = await uploadFileToCloud(croppedFile, "/products/covers");
      setNuevoProducto((prev) => ({ ...prev, imagenes: [url] }));
      closeCoverCropModal();
    } catch (err) {
      Swal.fire({
        title: "Error al cargar portada",
        text: err.message,
        icon: "error",
        confirmButtonColor: "#0f172a"
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleUploadCourseFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingFiles(true);
    try {
      const uploadedItems = await Promise.all(
        files.map(async (file) => {
          const meta = detectFileMetadata(file.name, file.type);
          const url = await uploadFileToCloud(file, "/products/materials");
          const sizeMB = (file.size / (1024 * 1024)).toFixed(2) + " MB";

          let pdfBase64 = null;
          if (meta.badge === "PDF") {
            pdfBase64 = await new Promise((resolve) => {
              const r = new FileReader();
              r.onload = () => resolve(r.result.split(",")[1]);
              r.onerror = () => resolve(null);
              r.readAsDataURL(file);
            });
          }

          const item = {
            name: file.name,
            url,
            fileType: meta.fileType,
            badge: meta.badge,
            size: sizeMB,
            _pdfBase64: pdfBase64
          };
          return withDefaultFilePermissions(item, nuevoProducto);
        })
      );

      setNuevoProducto((prev) => ({
        ...prev,
        archivosInfoproducto: [...prev.archivosInfoproducto, ...uploadedItems]
      }));

      Swal.fire({
        title: "¡Archivos agregados al curso!",
        text: `Se cargaron ${uploadedItems.length} archivo(s) (PowerPoint / PDF / Word) correctamente.`,
        icon: "success",
        timer: 2000,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire({
        title: "Error al subir archivos",
        text: err.message || "Revisa tu conexión e intenta nuevamente.",
        icon: "error",
        confirmButtonColor: "#0f172a"
      });
    } finally {
      setUploadingFiles(false);
      e.target.value = null;
    }
  };

  const generateScenariosFromPdfBase64 = async (pdfBase64, fileName = "Documento.pdf") => {
    if (!pdfBase64) return;
    setGeneratingFromPdf(true);
    setPdfGenerationProgress(6);
    setLastPdfNameUsed(fileName);

    const estimatedMs = Math.max(5000, scenarioCountToGenerate * 1200);
    const tickMs = 250;
    const progressTimer = setInterval(() => {
      setPdfGenerationProgress((prev) => {
        if (prev >= 92) return prev;
        const remaining = 92 - prev;
        const stepIncrement = Math.max(0.6, (remaining * tickMs) / (estimatedMs * 0.45));
        return Math.min(92, Number((prev + stepIncrement).toFixed(1)));
      });
    }, tickMs);

    try {
      const res = await axios.post(
        `${API_URL}/api/pronunciation/generate-from-pdf`,
        {
          pdfBase64,
          fileName,
          scenarioCount: scenarioCountToGenerate,
          audience: nuevoProducto.audience || "estudiantes"
        },
        { timeout: 120000 }
      );

      const generatedScenarios = Array.isArray(res.data?.scenarios) ? res.data.scenarios : [];

      if (generatedScenarios.length === 0) {
        throw new Error("La IA no devolvió escenarios válidos.");
      }

      clearInterval(progressTimer);
      setPdfGenerationProgress(100);

      const existing = Array.isArray(nuevoProducto.speakingActivities)
        ? nuevoProducto.speakingActivities
        : [];
      let replaceExisting = false;

      if (existing.length > 0) {
        const modeChoice = await Swal.fire({
          title: `Se extrajeron ${generatedScenarios.length} escenario(s) del PDF`,
          text: `Ya hay ${existing.length} escenario(s) cargado(s). ¿Deseas reemplazarlos o agregar los nuevos al final?`,
          icon: "question",
          showDenyButton: true,
          showCancelButton: true,
          confirmButtonText: "Reemplazar actuales",
          denyButtonText: "Agregar al final",
          cancelButtonText: "Cancelar",
          confirmButtonColor: "#19191B",
          denyButtonColor: "#7c3aed",
          cancelButtonColor: "#64748b"
        });
        if (modeChoice.isDismissed) return;
        replaceExisting = modeChoice.isConfirmed;
      }

      const nextBase = replaceExisting
        ? generatedScenarios
        : [...existing, ...generatedScenarios];
      const merged = nextBase.map((sc, i) => ({
        ...sc,
        num: String(i + 1).padStart(2, "0")
      }));

      setNuevoProducto((prev) => ({
        ...prev,
        speakingActivities: merged
      }));

      const totalQuestions = generatedScenarios.reduce(
        (acc, sc) => acc + (Array.isArray(sc.questions) ? sc.questions.length : 0),
        0
      );

      setActiveScenarioIdx(replaceExisting ? 0 : existing.length);
      setActiveQuestionIdx(0);
      setStep(3);

      Swal.fire({
        title: "¡Ejercicios IA generados desde el PDF!",
        text: `Se ${replaceExisting ? "cargaron" : "crearon"} ${generatedScenarios.length} escenario(s) con ${totalQuestions} pregunta(s) con el formato de práctica oral.`,
        icon: "success",
        confirmButtonColor: "#0f172a"
      });
    } catch (error) {
      clearInterval(progressTimer);
      console.error("Error generating scenarios from PDF:", error.response?.data || error);
      Swal.fire({
        title: "No se pudieron generar los ejercicios con IA",
        text:
          error.response?.data?.details ||
          error.response?.data?.error ||
          "El servicio de IA está temporalmente saturado o no pudo procesar el PDF. Intenta nuevamente en unos segundos.",
        icon: "warning",
        confirmButtonColor: "#0f172a"
      });
    } finally {
      clearInterval(progressTimer);
      setGeneratingFromPdf(false);
      setPdfGenerationProgress(0);
    }
  };

  const handlePdfUploadForAiExercises = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const pdfBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = (err) => reject(err);
        reader.readAsDataURL(file);
      });

      await generateScenariosFromPdfBase64(pdfBase64, file.name);
    } catch (err) {
      Swal.fire({
        title: "Error al leer el PDF",
        text: "Por favor selecciona un archivo PDF válido.",
        icon: "error",
        confirmButtonColor: "#0f172a"
      });
    } finally {
      e.target.value = null;
    }
  };

  const handleAddEmptyScenario = () => {
    setNuevoProducto((prev) => {
      const current = Array.isArray(prev.speakingActivities) ? prev.speakingActivities : [];
      const nextNum = String(current.length + 1).padStart(2, "0");
      const newSc = {
        num: nextNum,
        emoji: "🗣️",
        title: `New Scenario ${nextNum}`,
        topics: ["speaking", "vocabulary", "fluency"],
        questions: [
          {
            q: "Describe this situation and how you would communicate effectively.",
            hint: "Use: 'First, I would...' / 'In my opinion...'",
            vocab: ["phrase", "context", "fluency", "response", "detail"]
          },
          {
            q: "Role-play asking two polite questions in this context.",
            hint: "Use: 'Could you please tell me...?' / 'I was wondering if...'",
            vocab: ["request", "polite", "information", "confirm", "option"]
          },
          {
            q: "How would you solve an unexpected problem in this scenario?",
            hint: "Structure: explain the issue → propose a solution → thank the listener.",
            vocab: ["solution", "alternative", "assist", "resolve", "outcome"]
          }
        ]
      };
      const updated = [...current, newSc];
      setActiveScenarioIdx(updated.length - 1);
      setActiveQuestionIdx(0);
      return { ...prev, speakingActivities: updated };
    });
  };

  const handleLoadDefault15Scenarios = () => {
    setNuevoProducto((prev) => ({
      ...prev,
      speakingActivities: DEFAULT_HTML_SCENARIOS
    }));
    setActiveScenarioIdx(0);
    setActiveQuestionIdx(0);
  };

  const handleUpdateScenarioField = (scIdx, field, value) => {
    setNuevoProducto((prev) => {
      const list = [...(prev.speakingActivities || [])];
      if (!list[scIdx]) return prev;
      list[scIdx] = { ...list[scIdx], [field]: value };
      return { ...prev, speakingActivities: list };
    });
  };

  const handleUpdateQuestionField = (scIdx, qIdx, field, value) => {
    setNuevoProducto((prev) => {
      const list = [...(prev.speakingActivities || [])];
      if (!list[scIdx]) return prev;
      const questions = [...(list[scIdx].questions || [])];
      if (!questions[qIdx]) return prev;
      questions[qIdx] = { ...questions[qIdx], [field]: value };
      list[scIdx] = { ...list[scIdx], questions };
      return { ...prev, speakingActivities: list };
    });
  };

  const handleDeleteScenario = (scIdx) => {
    setNuevoProducto((prev) => {
      const filtered = (prev.speakingActivities || [])
        .filter((_, idx) => idx !== scIdx)
        .map((sc, idx) => ({ ...sc, num: String(idx + 1).padStart(2, "0") }));
      setActiveScenarioIdx(Math.max(0, scIdx - 1));
      setActiveQuestionIdx(0);
      return { ...prev, speakingActivities: filtered };
    });
  };

  const handleSaveCourse = async () => {
    if (!nuevoProducto.audience) {
      setStep(1);
      Swal.fire({
        title: "Selecciona el tipo de material",
        text: "Primero indica si el material es para Docentes, Estudiantes o Lectura.",
        icon: "warning",
        confirmButtonColor: "#0f172a"
      });
      return;
    }

    if (!nuevoProducto.nombre.trim()) {
      setStep(1);
      Swal.fire({
        title: "Falta el nombre del curso",
        text: "Escribe un título para identificar este curso o material.",
        icon: "warning",
        confirmButtonColor: "#0f172a"
      });
      return;
    }

    setSavingCourse(true);
    try {
      const cleanFiles = (nuevoProducto.archivosInfoproducto || []).map(({ _pdfBase64, ...rest }) => rest);
      const scenariosToSave = Array.isArray(nuevoProducto.speakingActivities)
        ? nuevoProducto.speakingActivities
        : [];

      const priceNum = Number(nuevoProducto.precioInfoproducto) || 0;

      const payload = {
        ...nuevoProducto,
        precioInfoproducto: priceNum,
        archivosInfoproducto: cleanFiles,
        speakingActivities: scenariosToSave,
        origenDeVenta: "admin",
        esInfoproducto: true,
        alerta: 0,
        variantes: [
          {
            color: nuevoProducto.color || "#0f172a",
            almacenamiento: "Digital",
            stock: 9999,
            costoDeCompra: 0,
            precioAlPublico: priceNum,
            precioMayorista: priceNum,
            precioRevendedor: priceNum
          }
        ]
      };

      const response = await fetch(`${API_URL}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || "No se pudo guardar el curso.");
      }

      const matLabel =
        MATERIAL_TYPES.find((m) => m.id === nuevoProducto.audience)?.title || "Estudiantes";

      Swal.fire({
        title: "¡Curso Creado con Éxito!",
        html: `El curso <b>"${nuevoProducto.nombre}"</b> (${matLabel}) se guardó con <b>${cleanFiles.length} archivo(s)</b> y <b>${scenariosToSave.length} escenarios interactivos de IA</b>.`,
        icon: "success",
        confirmButtonColor: "#0f172a"
      });

      setNuevoProducto(initialProductState);
      setLastPdfNameUsed("");
      setStep(1);
    } catch (error) {
      Swal.fire({
        title: "Error al guardar",
        text: error.message || "Error de conexión con el servidor.",
        icon: "error",
        confirmButtonColor: "#0f172a"
      });
    } finally {
      setSavingCourse(false);
    }
  };

  const currentMaterialType = MATERIAL_TYPES.find((m) => m.id === nuevoProducto.audience);
  const currentScenarios = nuevoProducto.speakingActivities || [];
  const selectedScenario = currentScenarios[activeScenarioIdx] || null;
  const selectedQuestion =
    selectedScenario?.questions?.[activeQuestionIdx] || selectedScenario?.questions?.[0] || null;

  return (
    <div className="p-4 space-y-4 max-w-6xl mx-auto bg-[#E8E6DF] rounded-2xl font-['Inter',sans-serif] text-neutral-900">
      {showPreviewModal && (
        <CourseInteractivePreviewModal
          producto={nuevoProducto}
          onClose={() => setShowPreviewModal(false)}
        />
      )}

      {showPurchasedPreviewModal &&
        createPortal(
          <MisCursos
            previewCourse={nuevoProducto}
            onClosePreview={() => setShowPurchasedPreviewModal(false)}
          />,
          document.body
        )}

      {/* ── HEADER COMPACTO DEL MÓDULO ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-neutral-900 tracking-tight">
            Configurador de Cursos
          </h1>
          <p className="text-xs text-neutral-500">
            Selecciona el tipo de material, sube archivos y genera ejercicios interactivos con IA.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPreviewModal(true)}
            className="h-8 px-3 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#FAF9F6] text-neutral-700 border border-[#E2E2DC] transition-colors"
          >
            <FiEye className="w-3.5 h-3.5 text-neutral-500" />
            <span>Vista Venta</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPurchasedPreviewModal(true)}
            className="h-8 px-3 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 bg-white hover:bg-[#FAF9F6] text-neutral-700 border border-[#E2E2DC] transition-colors"
          >
            <FiBookOpen className="w-3.5 h-3.5 text-neutral-500" />
            <span>Vista Alumno</span>
          </button>

          <button
            type="button"
            onClick={handleSaveCourse}
            disabled={savingCourse}
            className="h-8 px-3.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors disabled:opacity-50"
          >
            <FiCheck className="w-3.5 h-3.5" />
            <span>{savingCourse ? "Guardando..." : "Publicar Curso"}</span>
          </button>
        </div>
      </div>

      {/* ── BARRA COMPACTA DE 3 PASOS NAVEGABLES ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {[
          {
            num: 1,
            title: "1. Tipo y Datos",
            sub: currentMaterialType
              ? `${currentMaterialType.emoji} ${currentMaterialType.title}`
              : "Docentes, Estudiantes o Lectura"
          },
          {
            num: 2,
            title: `2. Archivos (${nuevoProducto.archivosInfoproducto.length})`,
            sub: "PPT, PDF, Word y permisos"
          },
          {
            num: 3,
            title: `3. Ejercicios IA (${currentScenarios.length})`,
            sub: "Escenarios y preguntas"
          }
        ].map((item) => {
          const isActive = step === item.num;
          const isDone =
            (item.num === 1 && nuevoProducto.audience && nuevoProducto.nombre) ||
            (item.num === 2 && nuevoProducto.archivosInfoproducto.length > 0) ||
            (item.num === 3 && currentScenarios.length > 0);

          return (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num)}
              className={`px-3 py-2 rounded-xl border text-left transition-colors flex items-center gap-2.5 shadow-xs ${
                isActive
                  ? "bg-[#19191B] border-neutral-900 text-white"
                  : isDone
                  ? "bg-white border-[#DCF3E3] text-neutral-900 hover:bg-[#FAF9F6]"
                  : "bg-white border-[#ECECE6] text-neutral-700 hover:bg-[#FAF9F6]"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-lg flex items-center justify-center font-semibold text-[11px] shrink-0 ${
                  isActive
                    ? "bg-white/15 text-white"
                    : isDone
                    ? "bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3]"
                    : "bg-[#F3F2EE] text-neutral-600"
                }`}
              >
                {isDone && !isActive ? <FiCheck className="w-3.5 h-3.5" /> : item.num}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium truncate">{item.title}</p>
                <p
                  className={`text-[11px] truncate ${
                    isActive ? "text-neutral-300" : "text-neutral-500"
                  }`}
                >
                  {item.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* PASO 1: TIPO DE MATERIAL + DATOS BÁSICOS                            */}
      {/* =================================================================== */}
      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="space-y-6"
          >
            {/* 1.1 CONSULTA DE TIPO DE MATERIAL */}
            <div className="bg-[#F6F5F0] rounded-2xl p-6 border border-[#D8D6CE] shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-medium text-neutral-800">
                    ¿Qué tipo de material vas a cargar primero?
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Selecciona el enfoque del curso para adaptar el visor y el generador de ejercicios con IA.
                  </p>
                </div>
                {currentMaterialType && (
                  <span className="px-3 py-1 rounded-xl bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3] text-xs font-medium self-start sm:self-center">
                    Seleccionado: {currentMaterialType.emoji} {currentMaterialType.title}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {MATERIAL_TYPES.map((type) => {
                  const isSelected = nuevoProducto.audience === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => handleSelectMaterialType(type.id)}
                      className={`p-5 rounded-2xl border text-left transition-colors flex flex-col justify-between h-full ${
                        isSelected
                          ? "border-neutral-900 bg-[#FAF9F6]"
                          : "border-[#ECECE6] bg-white hover:bg-[#F8F8F5]"
                      }`}
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="w-10 h-10 rounded-xl bg-[#F3F2EE] border border-[#ECECE6] flex items-center justify-center text-xl">
                          {type.emoji}
                        </div>
                        <div
                          className={`w-5 h-5 rounded-xl border flex items-center justify-center ${
                            isSelected
                              ? "bg-[#19191B] border-neutral-900 text-white"
                              : "border-[#E2E2DC] bg-white"
                          }`}
                        >
                          {isSelected && <FiCheck className="w-3.5 h-3.5" />}
                        </div>
                      </div>

                      <div>
                        <span className="inline-block text-xs font-medium text-neutral-500 uppercase tracking-wider mb-1">
                          {type.badge}
                        </span>
                        <h3 className="text-base font-medium text-neutral-800 mb-1">{type.title}</h3>
                        <p className="text-xs text-neutral-500 leading-relaxed">{type.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1.2 INFORMACIÓN ESENCIAL DEL CURSO */}
            <div className="bg-[#F6F5F0] rounded-2xl p-6 border border-[#D8D6CE] shadow-sm space-y-6">
              <h2 className="text-base font-medium text-neutral-800 flex items-center gap-2">
                <FiFileText className="w-5 h-5 text-neutral-500" />
                <span>Información Básica del Curso</span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Nombre y Precio */}
                <div className="md:col-span-8">
                  <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider block mb-1.5">
                    Nombre del Curso o Material *
                  </label>
                  <input
                    type="text"
                    value={nuevoProducto.nombre}
                    onChange={(e) =>
                      setNuevoProducto((p) => ({ ...p, nombre: e.target.value }))
                    }
                    placeholder="Ej: 15 Speaking Scenarios for Travel & Daily Life"
                    className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                  />
                </div>

                <div className="md:col-span-4">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                      Precio de Venta ($) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setNuevoProducto((p) => ({ ...p, precioInfoproducto: "0" }))
                      }
                      className="text-xs font-medium text-neutral-700 hover:underline"
                    >
                      Poner Gratis ($0)
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={nuevoProducto.precioInfoproducto}
                    onChange={(e) =>
                      setNuevoProducto((p) => ({ ...p, precioInfoproducto: e.target.value }))
                    }
                    placeholder="Ej: 149"
                    className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                  />
                </div>

                {/* Categoría */}
                <div className="md:col-span-6">
                  <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider block mb-1.5">
                    Categoría del Curso
                  </label>
                  <select
                    value={nuevoProducto.categoria}
                    onChange={(e) =>
                      setNuevoProducto((p) => ({ ...p, categoria: e.target.value }))
                    }
                    className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                  >
                    <option value="">Seleccionar categoría...</option>
                    <option value="B1 / B2 · British English">B1 / B2 · British English</option>
                    <option value="Viajeros & Turismo">Viajeros &amp; Turismo</option>
                    <option value="Fluidez & Conversación">Fluidez &amp; Conversación</option>
                    <option value="Especialización Docente">Especialización Docente</option>
                    <option value="Comprensión Lectora">Comprensión Lectora</option>
                    {categorias.map((c) => (
                      <option key={c.categoryId} value={c.categoryName}>
                        {c.categoryName}
                      </option>
                    ))}
                  </select>
                  <CategoryManager
                    categorias={categorias}
                    onChanged={fetchCategories}
                    onRenamed={(oldName, newName) =>
                      setNuevoProducto((p) => (p.categoria === oldName ? { ...p, categoria: newName } : p))
                    }
                    onDeleted={(name) =>
                      setNuevoProducto((p) => (p.categoria === name ? { ...p, categoria: "" } : p))
                    }
                  />
                </div>

                <div className="md:col-span-6">
                  <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider block mb-1.5">
                    O Crear Nueva Categoría Rápida
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      placeholder="Ej: Business English"
                      className="flex-1 h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={handleAddCategory}
                      className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors"
                    >
                      <FiPlus className="w-4 h-4" /> Crear
                    </button>
                  </div>
                </div>

                {/* NIVEL DE INGLÉS REQUERIDO */}
                <div className="md:col-span-12 bg-[#ECEAE2] border border-[#D8D6CE] rounded-2xl p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider flex items-center gap-1.5">
                        <FiAward className="w-4 h-4 text-neutral-500" />
                        Nivel de Inglés Necesario para Completar el Curso (MCER / CEFR) *
                      </label>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Selecciona el nivel de inglés recomendado para este curso.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3] text-xs font-medium self-start sm:self-center shrink-0">
                      Nivel: {nuevoProducto.subcategoria || "B1 / B2 · Intermedio a Intermedio Alto"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {ENGLISH_LEVELS.map((lvl) => {
                      const isSelected =
                        nuevoProducto.subcategoria === lvl.label ||
                        nuevoProducto.subcategoria === lvl.code;
                      return (
                        <button
                          key={lvl.code}
                          type="button"
                          onClick={() =>
                            setNuevoProducto((p) => ({ ...p, subcategoria: lvl.label }))
                          }
                          className={`h-9 px-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-1.5 text-xs font-medium ${
                            isSelected
                              ? "bg-[#19191B] border-neutral-900 text-white"
                              : "bg-white border-[#E2E2DC] text-neutral-700 hover:bg-[#F3F2EE]"
                          }`}
                        >
                          <span className="truncate">{lvl.short}</span>
                          {isSelected && <FiCheck className="w-4 h-4 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider shrink-0">
                      O nivel personalizado:
                    </span>
                    <input
                      type="text"
                      value={nuevoProducto.subcategoria || ""}
                      onChange={(e) =>
                        setNuevoProducto((p) => ({ ...p, subcategoria: e.target.value }))
                      }
                      placeholder="Ej: B1 / B2 · British English, A2+ Pre-Intermediate..."
                      className="flex-1 h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                    />
                  </div>
                </div>

                {/* Beneficios / Resumen del Curso */}
                <div className="md:col-span-7">
                  <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider block mb-1.5">
                    ¿Qué incluye o qué aprenderán en este curso? (Puntos clave)
                  </label>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={benefitInput}
                      onChange={(e) => setBenefitInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddBenefit();
                        }
                      }}
                      placeholder="Escribe un beneficio y presiona Enter..."
                      className="flex-1 h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={handleAddBenefit}
                      className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors"
                    >
                      <FiPlus className="w-4 h-4" /> Añadir
                    </button>
                  </div>

                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {nuevoProducto.descripcion
                      ? nuevoProducto.descripcion
                          .split("\n")
                          .filter(Boolean)
                          .map((line, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between gap-2 bg-[#FAF9F6] px-3 py-2 rounded-xl border border-[#ECECE6] text-xs text-neutral-700"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FiCheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="truncate">{line}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveBenefit(idx)}
                                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                              >
                                <FiTrash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))
                      : (
                        <p className="text-xs text-neutral-500 py-4 text-center bg-[#FAF9F6] rounded-xl border border-dashed border-[#E2E2DC]">
                          Agrega puntos descriptivos sobre el contenido del curso.
                        </p>
                      )}
                  </div>
                </div>

                {/* Portada del Curso */}
                <div className="md:col-span-5">
                  <label className="text-xs font-medium text-neutral-500 uppercase tracking-wider block mb-1.5">
                    Imagen de Portada
                  </label>
                  <div
                    onClick={() => coverFileInputRef.current?.click()}
                    className="h-40 rounded-2xl border border-dashed border-[#E2E2DC] hover:border-neutral-500 bg-[#FAF9F6] flex flex-col items-center justify-center cursor-pointer relative overflow-hidden transition-colors"
                  >
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadCoverImage}
                      className="hidden"
                    />
                    {nuevoProducto.imagenes?.[0] ? (
                      <>
                        <img
                          src={nuevoProducto.imagenes[0]}
                          alt="Portada"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-[#19191B]/55 opacity-0 hover:opacity-100 flex items-center justify-center gap-2 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCoverCropState({
                                isOpen: true,
                                imageSrc: nuevoProducto.imagenes[0],
                                fileName: "portada.jpg",
                                isObjectUrl: false
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#19191B] text-white font-medium text-xs hover:bg-neutral-800 transition-colors"
                          >
                            Ajustar
                          </button>
                          <span className="px-3 py-1.5 rounded-xl bg-white text-neutral-900 font-medium text-xs">
                            Cambiar
                          </span>
                        </div>
                      </>
                    ) : uploadingCover ? (
                      <div className="flex flex-col items-center text-neutral-700">
                        <FiRefreshCcw className="w-5 h-5 animate-spin mb-2" />
                        <span className="text-xs font-medium">Subiendo imagen...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center text-neutral-500 p-4 text-center">
                        <FiImage className="w-5 h-5 mb-1.5 text-neutral-400" />
                        <span className="text-xs font-medium text-neutral-700">
                          Clic para subir imagen de portada
                        </span>
                        <span className="text-xs text-neutral-400">JPG, PNG o WEBP</span>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <input
                      type="text"
                      value={coverUrlInput}
                      onChange={(e) => setCoverUrlInput(e.target.value)}
                      placeholder="O pega URL de imagen..."
                      className="flex-1 h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (coverUrlInput.trim()) {
                          setNuevoProducto((p) => ({ ...p, imagenes: [coverUrlInput.trim()] }));
                          setCoverUrlInput("");
                        }
                      }}
                      className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-white hover:bg-[#FAF9F6] text-neutral-700 border border-[#E2E2DC] transition-colors"
                    >
                      Usar URL
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* =================================================================== */}
        {/* PASO 2: ALMACENAR POWERPOINT, PDF Y ARCHIVOS WORD EN EL CURSO       */}
        {/* =================================================================== */}
        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="space-y-6"
          >
            <div className="bg-[#F6F5F0] rounded-2xl p-6 border border-[#D8D6CE] shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-medium text-neutral-800">
                    Archivos del Curso: PowerPoint, PDF y Word
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Sube presentaciones PowerPoint (.ppt, .pptx), guías en PDF (.pdf) y documentos Word (.doc, .docx).
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-xl bg-[#FFF1EB] border border-[#FDE0D3] text-[#F36B2B] text-xs font-medium">
                    📊 PowerPoint
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                    📄 PDF
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-[#F3F2EE] border border-[#ECECE6] text-neutral-700 text-xs font-medium">
                    📝 Word
                  </span>
                </div>
              </div>

              {/* Zona de Subida */}
              <div
                onClick={() => !uploadingFiles && courseFilesInputRef.current?.click()}
                className="border border-dashed border-[#E2E2DC] hover:border-neutral-500 rounded-2xl p-8 text-center cursor-pointer bg-[#FAF9F6] transition-colors"
              >
                <input
                  ref={courseFilesInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.ppt,.pptx,.doc,.docx,.mp4,.mp3,.png,.jpg,.jpeg,.webp,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  onChange={handleUploadCourseFiles}
                  className="hidden"
                />

                {uploadingFiles ? (
                  <div className="flex flex-col items-center justify-center py-4">
                    <FiRefreshCcw className="w-5 h-5 text-neutral-700 animate-spin mb-2" />
                    <p className="text-xs font-medium text-neutral-900">
                      Almacenando archivos en el curso...
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#ECECE6] text-neutral-700 flex items-center justify-center mb-3 shadow-xs">
                      <FiUploadCloud className="w-5 h-5" />
                    </div>
                    <p className="text-base font-medium text-neutral-800 mb-1">
                      Haz clic para seleccionar tus archivos PowerPoint, PDF o Word
                    </p>
                    <p className="text-xs text-neutral-500 max-w-md">
                      Puedes seleccionar varios archivos a la vez (.PPT, .PPTX, .PDF, .DOC, .DOCX, .MP4, .MP3).
                    </p>
                  </div>
                )}
              </div>

              {/* Lista de Archivos Almacenados */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium uppercase tracking-wider text-neutral-500 block">
                      Archivos Guardados en este Curso ({nuevoProducto.archivosInfoproducto.length})
                    </span>
                    {nuevoProducto.archivosInfoproducto.length > 0 && (
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Configurá individualmente qué archivos puede descargar, imprimir o solo ver el alumno.
                      </p>
                    )}
                  </div>
                  <FilePermissionsSummaryBar
                    files={nuevoProducto.archivosInfoproducto}
                    course={nuevoProducto}
                  />
                </div>

                {nuevoProducto.archivosInfoproducto.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#FAF9F6] border border-[#ECECE6] text-center text-xs text-neutral-500">
                    Aún no has cargado archivos. Sube un PowerPoint, PDF o Word arriba.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {nuevoProducto.archivosInfoproducto.map((archivo, idx) => {
                      const meta = detectFileMetadata(archivo.name, archivo.fileType);
                      const isPdf = meta.badge === "PDF";
                      const permBadge = getFilePermissionBadgeMeta(archivo, nuevoProducto);

                      return (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-white border border-[#ECECE6] shadow-xs flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-10 h-10 rounded-xl bg-[#FAF9F6] border border-[#ECECE6] flex items-center justify-center text-lg shrink-0">
                                {meta.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-neutral-900 truncate" title={archivo.name}>
                                  {archivo.name}
                                </p>
                                <div className="flex items-center gap-2 mt-1 flex-wrap">
                                  <span
                                    className={`text-[11px] font-medium px-2 py-0.5 rounded-lg border ${meta.badgeColor}`}
                                  >
                                    {meta.badge}
                                  </span>
                                  <span
                                    className={`text-[11px] font-medium px-2 py-0.5 rounded-lg border ${permBadge.badgeClass}`}
                                  >
                                    {permBadge.label}
                                  </span>
                                  {archivo.size && (
                                    <span className="text-[11px] text-neutral-500">
                                      {archivo.size}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isPdf && archivo._pdfBase64 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    generateScenariosFromPdfBase64(archivo._pdfBase64, archivo.name)
                                  }
                                  disabled={generatingFromPdf}
                                  className="h-8 px-2.5 text-[11px] font-medium rounded-xl inline-flex items-center justify-center gap-1.5 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors"
                                  title="Generar ejercicios IA desde este PDF"
                                >
                                  <FiCpu className="w-3.5 h-3.5" />
                                  <span>Crear IA</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setNuevoProducto((prev) => ({
                                    ...prev,
                                    archivosInfoproducto: prev.archivosInfoproducto.filter(
                                      (_, i) => i !== idx
                                    )
                                  }))
                                }
                                className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-neutral-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                                title="Eliminar archivo"
                              >
                                <FiTrash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-[#F1F1EB] space-y-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 block">
                              Permisos del archivo
                            </span>
                            <FilePermissionSwitches
                              file={archivo}
                              course={nuevoProducto}
                              onToggle={(action) =>
                                setNuevoProducto((prev) => ({
                                  ...prev,
                                  archivosInfoproducto: prev.archivosInfoproducto.map((item, i) =>
                                    i === idx
                                      ? buildUpdatedFilePermissions(item, action, prev)
                                      : item
                                  )
                                }))
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* =================================================================== */}
        {/* PASO 3: GENERAR EJERCICIOS CON IA DESDE UN PDF                      */}
        {/* =================================================================== */}
        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="space-y-6"
          >
            {/* 3.1 GENERADOR IA MEDIANTE PDF */}
            <div className="bg-[#F6F5F0] rounded-2xl p-6 border border-[#D8D6CE] shadow-sm space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="max-w-2xl">
                  <h2 className="text-base font-medium text-neutral-800 flex items-center gap-2">
                    <FiCpu className="w-5 h-5 text-neutral-500" />
                    <span>Crea los Ejercicios Interactivos mediante un PDF</span>
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1">
                    Sube un PDF con el contenido de la unidad. La IA extraerá vocabulario clave y creará automáticamente escenarios de práctica con 3 preguntas cada uno.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                  <select
                    value={scenarioCountToGenerate}
                    onChange={(e) => setScenarioCountToGenerate(Number(e.target.value))}
                    className="h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                  >
                    <option value={3}>3 Escenarios (9 preguntas)</option>
                    <option value={5}>5 Escenarios (15 preguntas)</option>
                    <option value={10}>10 Escenarios (30 preguntas)</option>
                    <option value={15}>15 Escenarios (45 preguntas)</option>
                  </select>

                  <input
                    ref={pdfAiInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handlePdfUploadForAiExercises}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => pdfAiInputRef.current?.click()}
                    disabled={generatingFromPdf}
                    className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors disabled:opacity-50"
                  >
                    {generatingFromPdf ? (
                      <>
                        <FiRefreshCcw className="w-4 h-4 animate-spin" />
                        <span>Analizando PDF...</span>
                      </>
                    ) : (
                      <>
                        <FiUploadCloud className="w-4 h-4" />
                        <span>Subir PDF y Generar Ejercicios IA</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {generatingFromPdf && (
                <div className="pt-3 border-t border-[#ECECE6] space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium text-neutral-700">
                    <span>
                      Generando {scenarioCountToGenerate} escenarios ({scenarioCountToGenerate * 3} preguntas) con IA...
                    </span>
                    <span className="tabular-nums font-semibold text-neutral-900">
                      {Math.round(pdfGenerationProgress)}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#E2E2DC] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#19191B] transition-all duration-300 ease-out"
                      style={{ width: `${Math.min(100, Math.max(0, pdfGenerationProgress))}%` }}
                    />
                  </div>
                </div>
              )}

              {nuevoProducto.archivosInfoproducto.some((f) => f._pdfBase64) && (
                <div className="pt-4 border-t border-[#ECECE6] flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    O genera desde un PDF cargado en el Paso 2:
                  </span>
                  {nuevoProducto.archivosInfoproducto
                    .map((pdfFile, originalIdx) => ({ pdfFile, originalIdx }))
                    .filter(({ pdfFile: f }) => f._pdfBase64)
                    .map(({ pdfFile, originalIdx }) => (
                      <div
                        key={originalIdx}
                        className="h-9 pl-3 pr-1 rounded-xl bg-[#F3F2EE] text-xs font-medium text-neutral-700 inline-flex items-center gap-2 border border-[#ECECE6]"
                      >
                        <span>📄 {pdfFile.name}</span>
                        <button
                          type="button"
                          disabled={generatingFromPdf}
                          onClick={() =>
                            generateScenariosFromPdfBase64(pdfFile._pdfBase64, pdfFile.name)
                          }
                          className="h-7 px-2.5 text-xs bg-[#19191B] hover:bg-neutral-800 text-white rounded-lg transition-colors disabled:opacity-50"
                        >
                          Generar IA
                        </button>
                        <button
                          type="button"
                          disabled={generatingFromPdf}
                          onClick={() =>
                            setNuevoProducto((prev) => ({
                              ...prev,
                              archivosInfoproducto: prev.archivosInfoproducto.filter(
                                (_, i) => i !== originalIdx
                              )
                            }))
                          }
                          className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-neutral-500 hover:text-red-700 hover:bg-red-50 transition-colors disabled:opacity-50"
                          title="Eliminar PDF"
                        >
                          <FiTrash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* 3.2 EDITOR VISUAL E INTERACTIVO DE LOS ESCENARIOS */}
            <div className="bg-[#F6F5F0] rounded-2xl p-6 border border-[#D8D6CE] shadow-sm space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-medium text-neutral-800 flex items-center gap-2">
                    <span>Escenarios Interactivos del Curso ({currentScenarios.length})</span>
                    {lastPdfNameUsed && (
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-xl bg-[#EDF9F0] text-[#29974D] border border-[#DCF3E3]">
                        Generado de: {lastPdfNameUsed}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Estos ejercicios se mostrarán al estudiante con selector de escenarios, grabación de voz y feedback IA.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {currentScenarios.length === 0 && (
                    <button
                      type="button"
                      onClick={handleLoadDefault15Scenarios}
                      className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-white hover:bg-[#FAF9F6] text-neutral-700 border border-[#E2E2DC] transition-colors"
                    >
                      Cargar Plantilla Ejemplo (3 Escenarios)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddEmptyScenario}
                    className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors"
                  >
                    <FiPlus className="w-4 h-4" /> Añadir Escenario Manual
                  </button>
                </div>
              </div>

              {currentScenarios.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#FAF9F6] border border-dashed border-[#E2E2DC] text-center">
                  <p className="text-base font-medium text-neutral-800 mb-1">
                    Sube un PDF arriba para que la IA cree los escenarios automáticamente
                  </p>
                  <p className="text-xs text-neutral-500">
                    O haz clic en &ldquo;Cargar Plantilla Ejemplo&rdquo; / &ldquo;Añadir Escenario Manual&rdquo; para empezar.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Selector de Escenarios */}
                  <div className="lg:col-span-5 bg-[#ECEAE2] rounded-2xl p-4 border border-[#D8D6CE]">
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#ECECE6]">
                      <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                        Escenarios ({currentScenarios.length})
                      </span>
                      <span className="text-xs text-neutral-400">Clic para editar</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {currentScenarios.map((sc, idx) => {
                        const isSelected = idx === activeScenarioIdx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setActiveScenarioIdx(idx);
                              setActiveQuestionIdx(0);
                            }}
                            className={`p-2.5 rounded-xl border text-center transition-colors flex flex-col items-center gap-0.5 ${
                              isSelected
                                ? "bg-[#19191B] border-neutral-900 text-white"
                                : "bg-white border-[#ECECE6] text-neutral-700 hover:bg-[#F3F2EE]"
                            }`}
                          >
                            <span className="text-lg">{sc.emoji}</span>
                            <span className="text-xs font-medium">{sc.num}</span>
                            <span className="text-xs opacity-80 line-clamp-1">
                              {sc.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Editor del Escenario Seleccionado */}
                  {selectedScenario && (
                    <div className="lg:col-span-7 bg-[#ECEAE2] rounded-2xl p-5 border border-[#D8D6CE] space-y-4">
                      <div className="flex items-center justify-between border-b border-[#ECECE6] pb-4 gap-3">
                        <div className="flex items-center gap-3 flex-1">
                          <input
                            type="text"
                            value={selectedScenario.emoji}
                            onChange={(e) =>
                              handleUpdateScenarioField(activeScenarioIdx, "emoji", e.target.value)
                            }
                            className="w-12 h-10 text-center text-lg bg-white border border-[#E2E2DC] rounded-xl focus:outline-none focus:border-neutral-400"
                            title="Emoji del escenario"
                          />
                          <div className="flex-1">
                            <span className="text-xs font-medium uppercase tracking-wider text-neutral-500 block mb-1">
                              Scenario {selectedScenario.num}
                            </span>
                            <input
                              type="text"
                              value={selectedScenario.title}
                              onChange={(e) =>
                                handleUpdateScenarioField(
                                  activeScenarioIdx,
                                  "title",
                                  e.target.value
                                )
                              }
                              className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteScenario(activeScenarioIdx)}
                          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 transition-colors"
                          title="Eliminar este escenario"
                        >
                          <FiTrash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Tópicos del Banner */}
                      <div>
                        <label className="text-xs font-medium uppercase tracking-wider text-neutral-500 block mb-1.5">
                          Tópicos del Escenario (separados por coma)
                        </label>
                        <input
                          type="text"
                          value={(selectedScenario.topics || []).join(", ")}
                          onChange={(e) =>
                            handleUpdateScenarioField(
                              activeScenarioIdx,
                              "topics",
                              e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean)
                            )
                          }
                          className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                        />
                      </div>

                      {/* Navegador de las 3 Preguntas (Q1, Q2, Q3) */}
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-xs font-medium text-neutral-500 uppercase tracking-wider mr-1">
                          Pregunta:
                        </span>
                        {(selectedScenario.questions || []).map((_, qIdx) => (
                          <button
                            key={qIdx}
                            type="button"
                            onClick={() => setActiveQuestionIdx(qIdx)}
                            className={`h-8 w-8 rounded-xl font-medium text-xs border transition-colors ${
                              qIdx === activeQuestionIdx
                                ? "bg-[#19191B] border-neutral-900 text-white"
                                : "bg-white border-[#E2E2DC] text-neutral-700 hover:bg-[#F3F2EE]"
                            }`}
                          >
                            {qIdx + 1}
                          </button>
                        ))}
                      </div>

                      {/* Campos de la Pregunta Activa */}
                      {selectedQuestion && (
                        <div className="bg-white rounded-2xl p-4 border border-[#ECECE6] space-y-4">
                          <div>
                            <label className="text-xs font-medium uppercase tracking-wider text-neutral-500 block mb-1.5">
                              Pregunta / Consigna Oral (Q{activeQuestionIdx + 1})
                            </label>
                            <textarea
                              rows={2}
                              value={selectedQuestion.q}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  activeScenarioIdx,
                                  activeQuestionIdx,
                                  "q",
                                  e.target.value
                                )
                              }
                              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-medium uppercase tracking-wider text-neutral-500 block mb-1.5">
                              Hint / Estructura Sugerida
                            </label>
                            <input
                              type="text"
                              value={selectedQuestion.hint}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  activeScenarioIdx,
                                  activeQuestionIdx,
                                  "hint",
                                  e.target.value
                                )
                              }
                              className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                            />
                          </div>

                          <div>
                            <label className="text-xs font-medium uppercase tracking-wider text-neutral-500 block mb-1.5">
                              Key Vocabulary (separado por comas)
                            </label>
                            <input
                              type="text"
                              value={(selectedQuestion.vocab || []).join(", ")}
                              onChange={(e) =>
                                handleUpdateQuestionField(
                                  activeScenarioIdx,
                                  activeQuestionIdx,
                                  "vocab",
                                  e.target.value
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean)
                                )
                              }
                              className="w-full h-10 px-3 py-1.5 text-xs rounded-xl border border-[#E2E2DC] bg-white text-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-400 focus:border-neutral-400 transition-colors"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── FOOTER DE NAVEGACIÓN ENTRE PASOS ── */}
      <div className="flex items-center justify-between bg-[#F6F5F0] p-4 rounded-2xl border border-[#D8D6CE] shadow-sm">
        <div>
          {step > 1 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-white hover:bg-[#FAF9F6] text-neutral-700 border border-[#E2E2DC] transition-colors"
            >
              <FiChevronLeft className="w-4 h-4" /> Paso Anterior
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !nuevoProducto.audience) {
                  Swal.fire({
                    title: "Elige el tipo de material primero",
                    text: "Selecciona si el material es Para Docentes, Para Estudiantes o Material de Lectura.",
                    icon: "info",
                    confirmButtonColor: "#0f172a"
                  });
                  return;
                }
                setStep((s) => s + 1);
              }}
              className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors"
            >
              <span>Siguiente Paso</span>
              <FiChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSaveCourse}
              disabled={savingCourse}
              className="h-10 px-4 text-xs font-medium rounded-xl inline-flex items-center justify-center gap-2 bg-[#19191B] hover:bg-neutral-800 text-white transition-colors disabled:opacity-50"
            >
              <FiCheck className="w-4 h-4" />
              <span>{savingCourse ? "Publicando Curso..." : "Guardar y Publicar Curso Completo"}</span>
            </button>
          )}
        </div>
      </div>

      <CoverImageCropModal
        isOpen={coverCropState.isOpen}
        imageSrc={coverCropState.imageSrc}
        fileName={coverCropState.fileName}
        isUploading={uploadingCover}
        onClose={closeCoverCropModal}
        onConfirm={handleConfirmCoverCrop}
      />
    </div>
  );
}
>>>>>>> 82fb47b (modification in course 1slklñ111)
