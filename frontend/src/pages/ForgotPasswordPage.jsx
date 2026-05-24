import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import api, { formatApiErrorDetail } from "../lib/api";
import { Loader2, UtensilsCrossed, Mail, ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            await api.post("/auth/forgot-password", { email: email.trim().toLowerCase() });
            setSent(true);
            toast.success("تم الإرسال!");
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
                    data-testid="forgot-password-card"
                    className="bg-white rounded-3xl p-8 shadow-xl border border-orange-100"
                >
                    {sent ? (
                        <div className="text-center">
                            <div className="h-20 w-20 mx-auto rounded-full bg-green-50 flex items-center justify-center mb-5">
                                <CheckCircle2 className="h-10 w-10 text-green-600" />
                            </div>
                            <h1 className="text-2xl font-black mb-2">تحقق من بريدك! 📧</h1>
                            <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
                                إذا الإيميل <span className="font-bold text-foreground">{email}</span> مسجل عندنا،
                                غادي يصلك رابط لإعادة تعيين كلمة المرور خلال دقائق.
                            </p>
                            <div className="bg-orange-50 rounded-2xl p-4 text-xs text-right space-y-1.5 mb-5">
                                <p className="font-bold text-foreground">💡 نصائح:</p>
                                <p className="text-muted-foreground">• تحقق من مجلد "Spam" / "Junk" إذا ما لقيتيش الإيميل</p>
                                <p className="text-muted-foreground">• الرابط صالح <strong>15 دقيقة</strong> فقط</p>
                                <p className="text-muted-foreground">• إذا ما وصلش، حاول مرة أخرى</p>
                            </div>
                            <Button
                                data-testid="back-to-login-btn"
                                onClick={() => navigate("/login")}
                                className="w-full rounded-full h-12 font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white"
                            >
                                العودة لتسجيل الدخول
                                <ArrowRight className="h-4 w-4 mr-2 rotate-180" />
                            </Button>
                        </div>
                    ) : (
                        <>
                            <h1 className="text-2xl sm:text-3xl font-black text-foreground mb-1 text-center">
                                نسيت كلمة المرور؟
                            </h1>
                            <p className="text-sm text-muted-foreground text-center mb-6">
                                دخل إيميلك وغادي نبعتو ليك رابط لإعادة التعيين
                            </p>

                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                        <Mail className="h-3.5 w-3.5 text-snacky-orange" />
                                        البريد الإلكتروني
                                    </Label>
                                    <Input
                                        data-testid="forgot-email-input"
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="example@gmail.com"
                                        dir="ltr"
                                        className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange text-right"
                                    />
                                </div>

                                {error && (
                                    <div className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold">
                                        {error}
                                    </div>
                                )}

                                <Button
                                    type="submit"
                                    data-testid="forgot-submit-btn"
                                    disabled={loading}
                                    className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                                >
                                    {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "إرسال الرابط"}
                                </Button>
                            </form>

                            <div className="mt-6 text-center text-sm">
                                <Link
                                    to="/login"
                                    className="text-snacky-orange font-bold hover:underline"
                                    data-testid="back-to-login-link"
                                >
                                    ← العودة لتسجيل الدخول
                                </Link>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
