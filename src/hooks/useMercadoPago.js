import { useState } from 'react';
import axios from 'axios';
import Swal from 'sweetalert2';
import { jwtDecode } from 'jwt-decode';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const getValidSessionToken = () => {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try {
    const decoded = jwtDecode(token);
    if (!decoded?.email || (decoded?.exp && decoded.exp * 1000 <= Date.now())) {
      return null;
    }
    return { token, email: String(decoded.email).trim().toLowerCase() };
  } catch {
    return null;
  }
};

/**
 * Hook personalizado para manejar la integración con Mercado Pago Checkout Pro (SDK v2)
 */
export const useMercadoPago = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  /**
   * Genera la preferencia en el backend y redirige al usuario a Mercado Pago
   * @param {Object} checkoutData - Datos de la orden ({ items, shippingCost, cellphone, name, address, etc. })
   */
  const handlePayment = async (checkoutData) => {
    const session = getValidSessionToken();
    if (!session) {
      const msg = 'Debes crear una cuenta o iniciar sesión antes de realizar el pago.';
      setError(msg);
      const result = await Swal.fire({
        icon: 'info',
        title: 'Cuenta requerida para pagar',
        text: 'Primero creá tu usuario o iniciá sesión así podemos asignarte el curso correctamente.',
        showCancelButton: true,
        confirmButtonText: 'Crear cuenta',
        cancelButtonText: 'Iniciar sesión',
        confirmButtonColor: '#7c3aed',
        cancelButtonColor: '#4b5563',
        background: '#1f2937',
        color: '#f9fafb'
      });
      if (result.isConfirmed) {
        window.location.href = '/signup?redirect=/cart';
      } else if (result.dismiss === Swal.DismissReason.cancel) {
        window.location.href = '/login?redirect=/cart';
      }
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Petición al endpoint canónico de creación de preferencia con sesión autenticada
      const response = await axios.post(
        `${API_URL}/api/create-preference`,
        {
          ...checkoutData,
          userEmail: session.email
        },
        {
          headers: {
            Authorization: `Bearer ${session.token}`
          }
        }
      );
      const { id, preferenceId, init_point, sandbox_init_point, payment_url } = response.data;

      const targetUrl = payment_url || init_point || sandbox_init_point;

      if (!targetUrl) {
        throw new Error('No se recibió la URL de pago de Mercado Pago.');
      }

      // Redirigir al Checkout Pro oficial
      window.location.href = targetUrl;
    } catch (err) {
      console.error('[MERCADOPAGO_CHECKOUT_ERROR]:', err);
      const errorMsg =
        err.response?.data?.details ||
        err.response?.data?.error ||
        err.message ||
        'Ocurrió un error al procesar el pago.';

      setError(errorMsg);

      Swal.fire({
        icon: 'error',
        title: 'Error al generar el pago',
        text: errorMsg,
        confirmButtonText: 'Entendido',
        confirmButtonColor: '#3085d6',
        background: '#1f2937',
        color: '#f9fafb'
      });
    } finally {
      setLoading(false);
    }
  };

  return {
    handlePayment,
    loading,
    error
  };
};

export default useMercadoPago;
