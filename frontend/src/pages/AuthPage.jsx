import { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { useAuth } from "../context/AuthContext";
import { formatApiErrorDetail } from "../lib/api";
import { Loader2, UtensilsCrossed, Mail, Phone, Lock, User } from "lucide-react";
import { toast } from "sonner";
import { AppLogoMark } from "../context/AppSettingsContext";

export default function AuthPage({ mode = "login" }) {
    const isLogin = mode === "login";
    const { login, register } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [form, setForm] = useState({
        name: "",
        email: "",
        phone: "",
        password: "",
    });
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            let userObj;
            if (isLogin) {
                userObj = await login(form.email, form.password);
                toast.success("مرحباً بك مجدداً!");
            } else {
                userObj = await register(form);
                toast.success("تم إنشاء الحساب بنجاح!");
            }
            const defaultRedirect = userObj?.role === "admin" ? "/admin" : "/";
            const redirectTo = location.state?.from || defaultRedirect;
            navigate(redirectTo, { replace: true });
        } catch (err) {
            setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen snacky-hero-gradient flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-md">
                <Link to="/" className="flex flex-col items-center justify-center gap-3 mb-8 group">
                    <div className="relative group-hover:scale-105 transition-transform">
                        <AppLogoMark
                            sizeClass="h-24 w-24 sm:h-28 sm:w-28"
                            roundedClass="rounded-3xl"
                            fallback={
                                <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-3xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-xl">
                                    <UtensilsCrossed className="h-12 w-12 sm:h-14 sm:w-14 text-white" strokeWidth={2.5} />
                                </div>
                            }
                        />
                        <span className="absolute -top-1 -left-1 h-4 w-4 rounded-full bg-snacky-yellow ring-2 ring-white" />
                    </div>
                    <div className="text-center">
                        <div className="text-3xl font-black text-snacky-orange leading-none">Snacky</div>
                        <div className="text-xs font-bold text-snacky-red mt-1">طاكوس، ساندويتش، باستيشيو</div>
                    </div>
                </Link>

                <div
                    data-testid={isLogin ? "login-card" : "register-card"}
                    className="bg-white rounded-3xl p-8 shadow-xl border border-orange-100"
                >
                    <h1 className="text-2xl sm:text-3xl font-black text-foreground mb-1 text-center">
                        {isLogin ? "تسجيل الدخول" : "إنشاء حساب جديد"}
                    </h1>
                    <p className="text-sm text-muted-foreground text-center mb-6">
                        {isLogin ? "أهلاً بعودتك إلى Snacky" : "إنضم إلى عائلة Snacky"}
                    </p>

                    <form
                        onSubmit={handleSubmit}
                        className="space-y-4"
                        autoComplete="on"
                        method="post"
                    >
                        {!isLogin && (
                            <div>
                                <Label htmlFor="name" className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                    <User className="h-3.5 w-3.5 text-snacky-orange" />
                                    الاسم الكامل
                                </Label>
                                <Input
                                    data-testid="auth-name-input"
                                    id="name"
                                    name="name"
                                    type="text"
                                    required
                                    autoComplete="name"
                                    value={form.name}
                                    onChange={handleChange}
                                    placeholder="مثلا: محمد العلوي"
                                    className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                                />
                            </div>
                        )}

                        <div>
                            <Label htmlFor="email" className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <Mail className="h-3.5 w-3.5 text-snacky-orange" />
                                البريد الإلكتروني
                            </Label>
                            <Input
                                data-testid="auth-email-input"
                                id="email"
                                name="email"
                                type="email"
                                required
                                autoComplete={isLogin ? "username" : "email"}
                                value={form.email}
                                onChange={handleChange}
                                placeholder="example@snacky.ma"
                                dir="ltr"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange text-right"
                            />
                        </div>

                        {!isLogin && (
                            <div>
                                <Label htmlFor="phone" className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                    <Phone className="h-3.5 w-3.5 text-snacky-orange" />
                                    رقم الهاتف
                                </Label>
                                <Input
                                    data-testid="auth-phone-input"
                                    id="phone"
                                    name="phone"
                                    type="tel"
                                    required
                                    value={form.phone}
                                    onChange={handleChange}
                                    placeholder="+212 6 00 00 00 00"
                                    dir="ltr"
                                    className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange text-right"
                                />
                            </div>
                        )}

                        <div>
                            <Label htmlFor="password" className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <Lock className="h-3.5 w-3.5 text-snacky-orange" />
                                كلمة المرور
                            </Label>
                            <Input
                                data-testid="auth-password-input"
                                id="password"
                                name="password"
                                type="password"
                                required
                                minLength={6}
                                autoComplete={isLogin ? "current-password" : "new-password"}
                                value={form.password}
                                onChange={handleChange}
                                placeholder="6 أحرف على الأقل"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                            />
                        </div>

                        {error && (
                            <div
                                data-testid="auth-error"
                                className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold"
                            >
                                {error}
                            </div>
                        )}

                        <Button
                            type="submit"
                            data-testid={isLogin ? "login-submit-btn" : "register-submit-btn"}
                            disabled={loading}
                            className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                        >
                            {loading ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : isLogin ? (
                                "دخول"
                            ) : (
                                "إنشاء الحساب"
                            )}
                        </Button>
                    </form>

                    <div className="mt-6 text-center text-sm">
                        {isLogin ? (
                            <span>
                                ليس لديك حساب؟{" "}
                                <Link
                                    to="/register"
                                    data-testid="goto-register"
                                    className="text-snacky-orange font-bold hover:underline"
                                >
                                    سجل الآن
                                </Link>
                            </span>
                        ) : (
                            <span>
                                لديك حساب بالفعل؟{" "}
                                <Link
                                    to="/login"
                                    data-testid="goto-login"
                                    className="text-snacky-orange font-bold hover:underline"
                                >
                                    تسجيل الدخول
                                </Link>
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
