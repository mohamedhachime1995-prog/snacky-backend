import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Loader2, UtensilsCrossed, Lock, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export default function ResetPasswordPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const token = params.get("token");
    const { user } = useAuth();

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!token) {
            setError("رابط غير صالح - الـ token مفقود");
        }
    }, [token]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        if (password.length < 6) {
            setError("كلمة المرور يجب أن تكون 6 أحرف على الأقل");
            return;
        }
        if (password !== confirm) {
            setError("كلمتا المرور غير متطابقتين");
            return;
        }
        setLoading(true);
        try {
            const { data } = await api.post("/auth/reset-password", {
                token,
                new_password: password,
            });
            localStorage.setItem("snacky_token", data.token);
            toast.success("تم تغيير كلمة المرور بنجاح!");
            // Send the user home; AuthContext will refresh on next page
            const redirect = data.user.role === "admin" ? "/admin" : "/";
            window.location.href = redirect;
        } catch (err) {
            setError(formatApiErrorDetail(err.response?.data?.detail) || "حدث خطأ");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen snacky-hero-gradient flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-md">
                <Link to="/" className="flex items-center justify-center gap-3 mb-8 group">
                    <div className="h-14 w-14 rounded-3xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                        <UtensilsCrossed className="h-7 w-7 text-white" strokeWidth={2.5} />
                    </div>
                    <div>
                        <div className="text-3xl font-black text-snacky-orange">Snacky</div>
                        <div className="text-xs font-bold text-snacky-red -mt-1">طاكوس، ساندويتش، باستيشيو</div>
                    </div>
                </Link>

                <div
                    data-testid="reset-password-card"
                    className="bg-white rounded-3xl p-8 shadow-xl border border-orange-100"
                >
                    <h1 className="text-2xl sm:text-3xl font-black text-foreground mb-1 text-center">
                        كلمة مرور جديدة
                    </h1>
                    <p className="text-sm text-muted-foreground text-center mb-6">
                        دخل كلمة المرور الجديدة باش تكمل
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <Lock className="h-3.5 w-3.5 text-snacky-orange" />
                                كلمة المرور الجديدة
                            </Label>
                            <Input
                                data-testid="reset-password-input"
                                type="password"
                                required
                                minLength={6}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="6 أحرف على الأقل"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                            />
                        </div>

                        <div>
                            <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <Lock className="h-3.5 w-3.5 text-snacky-orange" />
                                تأكيد كلمة المرور
                            </Label>
                            <Input
                                data-testid="reset-confirm-input"
                                type="password"
                                required
                                minLength={6}
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                placeholder="أعد كتابة كلمة المرور"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                            />
                        </div>

                        {error && (
                            <div
                                data-testid="reset-error"
                                className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold flex items-start gap-2"
                            >
                                <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        <Button
                            type="submit"
                            data-testid="reset-submit-btn"
                            disabled={loading || !token}
                            className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                        >
                            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "حفظ كلمة المرور الجديدة"}
                        </Button>
                    </form>

                    <div className="mt-6 text-center text-sm">
                        <Link
                            to="/login"
                            className="text-snacky-orange font-bold hover:underline"
                        >
                            ← العودة لتسجيل الدخول
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
