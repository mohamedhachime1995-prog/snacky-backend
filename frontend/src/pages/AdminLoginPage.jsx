import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { useAuth } from "../context/AuthContext";
import { formatApiErrorDetail } from "../lib/api";
import { Loader2, Lock, Mail, Shield, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export default function AdminLoginPage() {
    const { user, login } = useAuth();
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    // If already logged in as admin, redirect straight to /admin
    useEffect(() => {
        if (user && user.role === "admin") {
            navigate("/admin", { replace: true });
        }
    }, [user, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const u = await login(email, password);
            if (u.role !== "admin") {
                setError("هذا الحساب لا يملك صلاحيات الأدمن");
                toast.error("هذا الحساب ليس حساب أدمن");
                return;
            }
            toast.success("مرحباً بك في لوحة التحكم");
            navigate("/admin", { replace: true });
        } catch (err) {
            setError(
                formatApiErrorDetail(err.response?.data?.detail) ||
                    err.message ||
                    "فشل تسجيل الدخول"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 relative overflow-hidden">
            {/* Background accents */}
            <div className="absolute top-0 right-0 h-96 w-96 rounded-full bg-snacky-orange/20 blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-snacky-red/20 blur-3xl pointer-events-none" />

            <div className="w-full max-w-md relative">
                {/* Header */}
                <div className="text-center mb-6">
                    <div className="inline-flex h-16 w-16 rounded-3xl bg-gradient-to-br from-snacky-orange to-snacky-red items-center justify-center shadow-2xl mb-4">
                        <Shield className="h-8 w-8 text-white" strokeWidth={2.5} />
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-black text-white">
                        لوحة التحكم
                    </h1>
                    <p className="text-slate-400 text-sm mt-1">
                        Snacky · Admin Login
                    </p>
                </div>

                {/* Card */}
                <div
                    data-testid="admin-login-card"
                    className="bg-white rounded-3xl p-7 sm:p-8 shadow-2xl border border-slate-700"
                >
                    <h2 className="text-xl font-black mb-1">تسجيل الدخول</h2>
                    <p className="text-sm text-muted-foreground mb-5">
                        أدخل بيانات الأدمن للوصول إلى اللوحة
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <Label
                                htmlFor="admin-email"
                                className="text-sm font-bold mb-1.5 flex items-center gap-1"
                            >
                                <Mail className="h-3.5 w-3.5 text-snacky-orange" />
                                البريد الإلكتروني
                            </Label>
                            <Input
                                data-testid="admin-login-email"
                                id="admin-email"
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="admin@snacky.ma"
                                dir="ltr"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange text-right"
                            />
                        </div>

                        <div>
                            <Label
                                htmlFor="admin-password"
                                className="text-sm font-bold mb-1.5 flex items-center gap-1"
                            >
                                <Lock className="h-3.5 w-3.5 text-snacky-orange" />
                                كلمة المرور
                            </Label>
                            <Input
                                data-testid="admin-login-password"
                                id="admin-password"
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                            />
                        </div>

                        {error && (
                            <div
                                data-testid="admin-login-error"
                                className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold flex items-start gap-2"
                            >
                                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        <Button
                            type="submit"
                            data-testid="admin-login-submit"
                            disabled={loading}
                            className="w-full rounded-full h-12 text-base font-bold bg-gradient-to-r from-snacky-orange to-snacky-red hover:opacity-90 text-white shadow-lg active:scale-95 transition-all"
                        >
                            {loading ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                                <>
                                    <Shield className="h-4 w-4 ml-2" />
                                    دخول إلى اللوحة
                                </>
                            )}
                        </Button>
                    </form>

                    <div className="mt-5 text-center">
                        <button
                            type="button"
                            onClick={() => navigate("/login")}
                            className="text-xs text-muted-foreground hover:text-snacky-orange transition-colors"
                        >
                            دخول الزبائن العاديين →
                        </button>
                    </div>
                </div>

                <p className="text-center text-xs text-slate-500 mt-5">
                    🔒 وصول محمي · للمشرفين فقط
                </p>
            </div>
        </div>
    );
}
