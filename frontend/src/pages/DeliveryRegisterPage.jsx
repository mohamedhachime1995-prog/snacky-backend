import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import api, { formatApiErrorDetail } from "../lib/api";
import { Loader2, Phone, User, Bike, ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function DeliveryRegisterPage() {
    const { code } = useParams();
    const navigate = useNavigate();
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
        e.preventDefault();
        setError("");
        if (name.trim().length < 2) {
            setError("الاسم قصير جداً");
            return;
        }
        if (phone.trim().length < 7) {
            setError("رقم الهاتف غير صالح");
            return;
        }
        setLoading(true);
        try {
            const { data } = await api.post("/delivery/register", {
                code,
                name: name.trim(),
                phone: phone.trim(),
            });
            if (data?.token) {
                localStorage.setItem("snacky_token", data.token);
            }
            toast.success(`مرحباً ${data?.user?.name || ""}! تم التسجيل بنجاح`);
            // Redirect straight to delivery dashboard
            window.location.href = "/delivery";
        } catch (err) {
            setError(formatApiErrorDetail(err.response?.data?.detail) || "فشل التسجيل");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-gradient-to-br from-slate-900 via-snacky-orange-dark to-snacky-red relative overflow-hidden">
            <div className="absolute top-0 right-0 h-96 w-96 rounded-full bg-snacky-yellow/30 blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 h-96 w-96 rounded-full bg-snacky-red/40 blur-3xl pointer-events-none" />

            <div className="w-full max-w-md relative">
                <div className="text-center mb-6">
                    <div className="inline-flex h-16 w-16 rounded-3xl bg-white items-center justify-center shadow-2xl mb-4">
                        <Bike className="h-8 w-8 text-snacky-orange" strokeWidth={2.5} />
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-black text-white">انضم لفريق المندوبين</h1>
                    <p className="text-white/80 text-sm mt-1">Snacky · Delivery</p>
                </div>

                <div
                    data-testid="delivery-register-card"
                    className="bg-white rounded-3xl p-7 sm:p-8 shadow-2xl"
                >
                    <h2 className="text-xl font-black mb-1">تسجيل مندوب جديد</h2>
                    <p className="text-sm text-muted-foreground mb-3">
                        عمر المعلومات وغادي تدخل مباشرة لمنطقة الطلبات
                    </p>

                    <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 mb-5 text-xs text-green-800 leading-relaxed flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
                        <span>هاد الرابط من مطعم <b>Snacky</b>. بعد التسجيل غادي تظهر فلائحة المندوبين عند المدير.</span>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <User className="h-3.5 w-3.5 text-snacky-orange" />
                                الاسم الكامل
                            </Label>
                            <Input
                                data-testid="delivery-register-name"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="مثلاً: محمد العلوي"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange"
                                autoComplete="name"
                            />
                        </div>

                        <div>
                            <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                <Phone className="h-3.5 w-3.5 text-snacky-orange" />
                                رقم الهاتف
                            </Label>
                            <Input
                                data-testid="delivery-register-phone"
                                type="tel"
                                required
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+212 6 00 00 00 00"
                                dir="ltr"
                                className="rounded-xl h-12 text-base border-2 focus-visible:ring-snacky-orange text-right"
                                autoComplete="tel"
                            />
                        </div>

                        {error && (
                            <div
                                data-testid="delivery-register-error"
                                className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold"
                            >
                                {error}
                            </div>
                        )}

                        <Button
                            type="submit"
                            data-testid="delivery-register-submit"
                            disabled={loading}
                            className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                        >
                            {loading ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                                <>تسجيل ودخول <ArrowRight className="h-4 w-4 mr-2 rotate-180" /></>
                            )}
                        </Button>

                        <button
                            type="button"
                            onClick={() => navigate("/delivery/login")}
                            className="w-full text-sm text-snacky-orange font-bold hover:underline"
                        >
                            عندك حساب من قبل؟ سجل الدخول هنا
                        </button>
                    </form>
                </div>

                <p className="text-center text-xs text-white/70 mt-5">
                    🛵 Snacky · ترحيب بكل المندوبين
                </p>
            </div>
        </div>
    );
}
