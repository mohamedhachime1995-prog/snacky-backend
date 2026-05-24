import { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "../ui/dialog";
import {
    Loader2, Bike, Plus, Trash2, Phone, KeyRound, RefreshCw, Copy,
} from "lucide-react";
import { toast } from "sonner";

export default function DeliveryAgentsManager() {
    const [agents, setAgents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [name, setName] = useState("");
    const [phone, setPhone] = useState("");
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await api.get("/admin/delivery-agents");
            setAgents(data);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
        const id = setInterval(load, 15000);
        return () => clearInterval(id);
    }, []);

    const create = async () => {
        if (!name.trim() || !phone.trim()) {
            toast.error("الاسم والهاتف إجباريان");
            return;
        }
        setSaving(true);
        try {
            await api.post("/admin/delivery-agents", { name: name.trim(), phone: phone.trim() });
            toast.success("تم إضافة المندوب");
            setName(""); setPhone(""); setDialogOpen(false);
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setSaving(false);
        }
    };

    const remove = async (agent) => {
        if (!window.confirm(`حذف المندوب "${agent.name}"؟`)) return;
        try {
            await api.delete(`/admin/delivery-agents/${agent.id}`);
            toast.success("تم الحذف");
            load();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    const copy = (text) => {
        navigator.clipboard.writeText(text);
        toast.success("تم النسخ");
    };

    return (
        <div className="bg-white rounded-3xl border border-orange-100 snacky-card-shadow overflow-hidden">
            <div className="flex items-center justify-between gap-4 p-5 border-b border-orange-100">
                <div className="flex items-center gap-2">
                    <Bike className="h-5 w-5 text-snacky-orange" />
                    <h2 className="text-lg font-black">المندوبين</h2>
                    <span className="text-xs font-bold text-muted-foreground bg-orange-50 rounded-full px-2.5 py-0.5">
                        {agents.length}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={load} variant="outline" className="rounded-full h-10 w-10 p-0 border-2 border-orange-200" aria-label="تحديث">
                        <RefreshCw className={`h-4 w-4 text-snacky-orange ${loading ? "animate-spin" : ""}`} />
                    </Button>
                    <Button
                        data-testid="admin-add-agent-btn"
                        onClick={() => setDialogOpen(true)}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-10 px-4"
                    >
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة مندوب
                    </Button>
                </div>
            </div>

            {loading && agents.length === 0 ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-snacky-orange" />
                </div>
            ) : agents.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    ما كاينش مندوبين بعد. زيد واحد باش يبدأ يتسلم الطلبات.
                </div>
            ) : (
                <div className="divide-y divide-orange-100" data-testid="admin-agents-list">
                    {agents.map((a) => (
                        <div
                            key={a.id}
                            data-testid={`admin-agent-${a.id}`}
                            className="p-4 hover:bg-orange-50/30 flex flex-wrap items-center gap-3"
                        >
                            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow">
                                <Bike className="h-5 w-5 text-white" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="font-bold">{a.name}</div>
                                <div className="text-xs text-muted-foreground flex items-center gap-1" dir="ltr">
                                    <Phone className="h-3 w-3" />
                                    {a.phone}
                                </div>
                            </div>
                            {a.active_otp ? (
                                <div
                                    data-testid={`admin-agent-otp-${a.id}`}
                                    className="flex items-center gap-2 bg-yellow-50 border-2 border-yellow-200 rounded-2xl px-3 py-2"
                                >
                                    <KeyRound className="h-4 w-4 text-yellow-700" />
                                    <div>
                                        <div className="text-[10px] font-bold text-yellow-700 uppercase">OTP نشط</div>
                                        <div className="font-black text-lg tracking-widest" dir="ltr">{a.active_otp}</div>
                                    </div>
                                    <button
                                        onClick={() => copy(a.active_otp)}
                                        className="h-8 w-8 rounded-full hover:bg-yellow-200 flex items-center justify-center"
                                        aria-label="نسخ"
                                    >
                                        <Copy className="h-3.5 w-3.5 text-yellow-700" />
                                    </button>
                                </div>
                            ) : (
                                <span className="text-xs text-muted-foreground italic">
                                    لا يوجد كود نشط
                                </span>
                            )}
                            <Button
                                onClick={() => remove(a)}
                                variant="outline"
                                className="rounded-full h-9 w-9 p-0 border-2 border-snacky-red/30 text-snacky-red hover:bg-red-50"
                                aria-label="حذف"
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                </div>
            )}

            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent dir="rtl" className="sm:max-w-md rounded-3xl">
                    <DialogHeader className="text-right">
                        <DialogTitle>إضافة مندوب جديد</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-3 py-2">
                        <div>
                            <Label className="font-bold text-sm mb-1.5">الاسم الكامل</Label>
                            <Input
                                data-testid="agent-form-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="مثلاً: محمد المندوب"
                                className="rounded-xl border-2 h-11"
                            />
                        </div>
                        <div>
                            <Label className="font-bold text-sm mb-1.5">رقم الهاتف</Label>
                            <Input
                                data-testid="agent-form-phone"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+212 6 00 00 00 00"
                                dir="ltr"
                                className="rounded-xl border-2 h-11 text-right"
                            />
                        </div>
                        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs">
                            💡 المندوب يدخل برقم هاتفه ويحصل على كود OTP. أنت كأدمن تشوف الكود هنا في هذه الصفحة لتعطيه له (واتساب/مكالمة).
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-full font-bold">
                            إلغاء
                        </Button>
                        <Button
                            data-testid="agent-form-save"
                            onClick={create}
                            disabled={saving}
                            className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold"
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "إضافة"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
