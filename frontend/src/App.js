import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { LocationProvider } from "@/context/LocationContext";
import { AppSettingsProvider } from "@/context/AppSettingsContext";
import Navbar from "@/components/Navbar";
import FloatingCart from "@/components/FloatingCart";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminRoute from "@/components/AdminRoute";
import LocationGate from "@/components/LocationGate";
import HomePage from "@/pages/HomePage";
import CategoryPage from "@/pages/CategoryPage";
import CartPage from "@/pages/CartPage";
import AuthPage from "@/pages/AuthPage";
import OrdersPage from "@/pages/OrdersPage";
import ConfirmationPage from "@/pages/ConfirmationPage";
import AdminPage from "@/pages/AdminPage";
import AdminLoginPage from "@/pages/AdminLoginPage";
import OrderPrintPage from "@/pages/OrderPrintPage";
import AgentEarningsPrintPage from "@/pages/AgentEarningsPrintPage";
import DeliveryLoginPage from "@/pages/DeliveryLoginPage";
import DeliveryHomePage from "@/pages/DeliveryHomePage";
import DeliveryOrderDetailPage from "@/pages/DeliveryOrderDetailPage";
import DeliveryEarningsPage from "@/pages/DeliveryEarningsPage";
import DeliveryAdminPage from "@/pages/DeliveryAdminPage";
import DeliveryRegisterPage from "@/pages/DeliveryRegisterPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/ResetPasswordPage";

function App() {
    return (
        <div className="App font-cairo">
            <BrowserRouter>
                <AuthProvider>
                    <AppSettingsProvider>
                        <CartProvider>
                            <LocationProvider>
                            <Routes>
                                <Route path="/login" element={<AuthPage mode="login" />} />
                                <Route path="/register" element={<AuthPage mode="register" />} />
                                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                                <Route path="/reset-password" element={<ResetPasswordPage />} />
                                <Route path="/admin/login" element={<AdminLoginPage />} />
                                <Route path="/delivery/login" element={<DeliveryLoginPage />} />
                                <Route path="/delivery-register/:code" element={<DeliveryRegisterPage />} />
                                <Route path="/delivery" element={<DeliveryHomePage />} />
                                <Route path="/delivery/order/:id" element={<DeliveryOrderDetailPage />} />
                                <Route path="/delivery/earnings" element={<DeliveryEarningsPage />} />
                                <Route
                                    path="/admin/orders/:id/print"
                                    element={
                                        <AdminRoute>
                                            <OrderPrintPage />
                                        </AdminRoute>
                                    }
                                />
                                <Route
                                    path="/admin/earnings/print"
                                    element={
                                        <AdminRoute>
                                            <AgentEarningsPrintPage />
                                        </AdminRoute>
                                    }
                                />
                                <Route
                                    path="/admin"
                                    element={
                                        <AdminRoute>
                                            <AdminPage />
                                        </AdminRoute>
                                    }
                                />
                                <Route
                                    path="/delivery-admin"
                                    element={
                                        <AdminRoute>
                                            <DeliveryAdminPage />
                                        </AdminRoute>
                                    }
                                />
                                <Route
                                    path="/*"
                                    element={
                                        <ProtectedRoute>
                                            <LocationGate>
                                                <Navbar />
                                                <Routes>
                                                    <Route path="/" element={<HomePage />} />
                                                    <Route path="/category/:slug" element={<CategoryPage />} />
                                                    <Route path="/cart" element={<CartPage />} />
                                                    <Route path="/orders" element={<OrdersPage />} />
                                                    <Route path="/confirmation/:id" element={<ConfirmationPage />} />
                                                </Routes>
                                                <FloatingCart />
                                            </LocationGate>
                                        </ProtectedRoute>
                                    }
                                />
                            </Routes>
                            <Toaster
                                position="top-center"
                                richColors
                                closeButton
                                toastOptions={{
                                    style: { fontFamily: "'Cairo', sans-serif", direction: "rtl" },
                                }}
                            />
                        </LocationProvider>
                        </CartProvider>
                    </AppSettingsProvider>
                </AuthProvider>
            </BrowserRouter>
        </div>
    );
}

export default App;
