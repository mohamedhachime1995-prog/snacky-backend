import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import api, { formatApiErrorDetail } from "../lib/api";
import { Loader2, Phone, Lock, Bike, ArrowRight } from "lucide-react";
import { toast } from "sonner";

export default function DeliveryLoginPage() {
    const navigate = useNavigate();
    const [step, setStep] = useState("phone"); // phone | code
    const [phone, setPhone] = useState("");
    const [code, setCode] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const requestOtp = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            await api.post("/delivery/request-otp", { phone: phone.trim() });
            toast.success("تم إنشاء الكود — تواصل مع المدير لاستلامه عبر واتساب");
            setStep("code");
        } catch (err) {
            setError(formatApiErrorDetail(err.response?.data?.detail) || "فشل الإرسال");
        } finally {
            setLoading(false);
        }
    };

    const verifyOtp = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const { data } = await api.post("/delivery/verify-otp", {
                phone: phone.trim(),
                code: code.trim(),
            });
            localStorage.setItem("snacky_token", data.token);
            toast.success("مرحباً بك!");
            window.location.href = "/delivery";
        } catch (err) {
            setError(formatApiErrorDetail(err.response?.data?.detail) || "كود غير صحيح");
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
                    <h1 className="text-3xl sm:text-4xl font-black text-white">منطقة المندوبين</h1>
                    <p className="text-white/80 text-sm mt-1">Snacky · Delivery</p>
                </div>

                <div
                    data-testid="delivery-login-card"
                    className="bg-white rounded-3xl p-7 sm:p-8 shadow-2xl"
                >
                    <h2 className="text-xl font-black mb-1">
                        {step === "phone" ? "أدخل رقم هاتفك" : "أدخل الكود"}
                    </h2>
                    <p className="text-sm text-muted-foreground mb-3">
                        {step === "phone"
                            ? "غادي يصيفط ليك المدير كود الدخول عبر واتساب"
                            : `الكود غادي يوصلك من المدير على واتساب رقم ${phone}`}
                    </p>
                    {step === "code" && (
                        <div className="bg-green-50 border border-green-200 rounded-xl px-3 py-2 mb-4 text-xs text-green-800 leading-relaxed">
                            💬 المدير غادي يصيفط ليك الكود على واتساب. إيلا ما وصلكش، تواصل معاه مباشرة.
                        </div>
                    )}

                    {step === "phone" ? (
                        <form onSubmit={requestOtp} className="space-y-4">
                            <div>
                                <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                    <Phone className="h-3.5 w-3.5 text-snacky-orange" />
                                    رقم الهاتف
                                </Label>
                                <Input
                                    data-testid="delivery-phone-input"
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
                                <div className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold">
                                    {error}
                                </div>
                            )}
                            <Button
                                type="submit"
                                data-testid="delivery-request-otp-btn"
                                disabled={loading}
                                className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                            >
                                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : (
                                    <>إرسال الكود <ArrowRight className="h-4 w-4 mr-2 rotate-180" /></>
                                )}
                            </Button>
                        </form>
                    ) : (
                        <form onSubmit={verifyOtp} className="space-y-4">
                            <div>
                                <Label className="text-sm font-bold mb-1.5 flex items-center gap-1">
                                    <Lock className="h-3.5 w-3.5 text-snacky-orange" />
                                    الكود (6 أرقام)
                                </Label>
                                <Input
                                    data-testid="delivery-otp-input"
                                    type="text"
                                    required
                                    inputMode="numeric"
                                    pattern="[0-9]{6}"
                                    maxLength={6}
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                                    placeholder="000000"
                                    dir="ltr"
                                    className="rounded-xl h-14 text-2xl text-center tracking-widest font-black border-2 focus-visible:ring-snacky-orange"
                                />
                            </div>
                            {error && (
                                <div className="bg-red-50 border-2 border-red-200 text-snacky-red rounded-xl px-4 py-3 text-sm font-bold">
                                    {error}
                                </div>
                            )}
                            <Button
                                type="submit"
                                data-testid="delivery-verify-btn"
                                disabled={loading || code.length !== 6}
                                className="w-full rounded-full h-12 text-base font-bold bg-snacky-orange hover:bg-snacky-orange-dark text-white shadow-lg active:scale-95 transition-all"
                            >
                                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : "دخول"}
                            </Button>
                            <button
                                type="button"
                                onClick={() => { setStep("phone"); setCode(""); setError(""); }}
                                className="w-full text-sm text-snacky-orange font-bold hover:underline"
                            >
                                ← تغيير رقم الهاتف
                            </button>
                        </form>
                    )}
                </div>

                <p className="text-center text-xs text-white/70 mt-5">
                    🛵 Snacky · للمندوبين فقط
                </p>
            </div>
        </div>
    );
}
