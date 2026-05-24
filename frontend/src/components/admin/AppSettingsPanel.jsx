import { useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { Button } from "../ui/button";
import {
    Image as ImageIcon, Upload, Loader2, Trash2, Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { useAppSettings, AppLogoMark } from "../../context/AppSettingsContext";

export default function AppSettingsPanel() {
    const { logo_url, refresh } = useAppSettings();
    const [uploading, setUploading] = useState(false);
    const [removing, setRemoving] = useState(false);
    const inputRef = useRef(null);
    const backend = process.env.REACT_APP_BACKEND_URL || "";
    const fullLogo = logo_url ? (logo_url.startsWith("http") ? logo_url : `${backend}${logo_url}`) : null;

    const onPick = () => inputRef.current?.click();

    const onUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            toast.error("الملف يجب أن يكون صورة");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            toast.error("حجم الصورة يتجاوز 5 ميجابايت");
            return;
        }
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append("file", file);
            await api.post("/admin/settings/app-logo", fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            await refresh();
            toast.success("تم تحديث صورة التطبيق");
        } catch (err) {
            toast.error(formatApiErrorDetail(err.response?.data?.detail));
        } finally {
            setUploading(false);
            if (inputRef.current) inputRef.current.value = "";
        }
    };

    const onRemove = async () => {
        if (!window.confirm("الرجوع للصورة الافتراضية؟")) return;
        setRemoving(true);
        try {
            await api.delete("/admin/settings/app-logo");
            await refresh();
            toast.success("تم الرجوع للصورة الافتراضية");
        } catch (err) {
            toast.error(formatApiErrorDetail(err.response?.data?.detail));
        } finally {
            setRemoving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-orange-100 snacky-card-shadow overflow-hidden">
                <div className="flex items-center justify-between gap-4 p-5 border-b border-orange-100">
                    <div className="flex items-center gap-2">
                        <ImageIcon className="h-5 w-5 text-snacky-orange" />
                        <h2 className="text-lg font-black">صورة / لوغو التطبيق</h2>
                    </div>
                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                    {/* Preview */}
                    <div className="flex flex-col items-center gap-3">
                        <div className="text-xs font-bold text-muted-foreground uppercase">
                            معاينة
                        </div>
                        <div className="flex items-center gap-3 bg-orange-50/50 border-2 border-dashed border-orange-200 rounded-2xl p-6">
                            <div className="relative">
                                <AppLogoMark
                                    sizeClass="h-20 w-20"
                                    roundedClass="rounded-3xl"
                                    fallback={
                                        <div className="h-20 w-20 rounded-3xl bg-gradient-to-br from-snacky-orange to-snacky-red flex items-center justify-center shadow-lg">
                                            <Sparkles className="h-10 w-10 text-white" strokeWidth={2} />
                                        </div>
                                    }
                                />
                                <span className="absolute -top-1 -left-1 h-4 w-4 rounded-full bg-snacky-yellow ring-2 ring-white" />
                            </div>
                            <div className="leading-tight">
                                <div className="font-black text-2xl text-snacky-orange">Snacky</div>
                                <div className="text-xs text-snacky-red font-bold -mt-1">سناكي</div>
                            </div>
                        </div>
                        {fullLogo ? (
                            <div className="text-[10px] text-muted-foreground italic break-all max-w-[260px] text-center">
                                صورة مخصصة مفعّلة
                            </div>
                        ) : (
                            <div className="text-[10px] text-muted-foreground italic">
                                الصورة الافتراضية (لم يتم رفع صورة بعد)
                            </div>
                        )}
                    </div>

                    {/* Controls */}
                    <div className="space-y-3">
                        <div className="text-sm text-muted-foreground leading-relaxed">
                            ارفع صورة مربعة (مثلاً 512×512) بتنسيق PNG أو JPG. الصورة غادي
                            تظهر فلوحة التحكم، الصفحة الرئيسية للزبون، صفحة المندوب،
                            وفـ تيكي الطلب اللي كيتطبع.
                        </div>
                        <input
                            ref={inputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                            className="hidden"
                            onChange={onUpload}
                            data-testid="app-logo-file-input"
                        />
                        <div className="flex flex-wrap gap-2">
                            <Button
                                data-testid="app-logo-upload-btn"
                                onClick={onPick}
                                disabled={uploading}
                                className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-11 px-5"
                            >
                                {uploading ? (
                                    <Loader2 className="h-4 w-4 animate-spin ml-1" />
                                ) : (
                                    <Upload className="h-4 w-4 ml-1" />
                                )}
                                رفع صورة جديدة
                            </Button>
                            {fullLogo && (
                                <Button
                                    data-testid="app-logo-remove-btn"
                                    onClick={onRemove}
                                    disabled={removing}
                                    variant="outline"
                                    className="rounded-full border-2 border-red-200 text-red-600 hover:bg-red-50 font-bold h-11 px-5"
                                >
                                    {removing ? (
                                        <Loader2 className="h-4 w-4 animate-spin ml-1" />
                                    ) : (
                                        <Trash2 className="h-4 w-4 ml-1" />
                                    )}
                                    رجوع للافتراضية
                                </Button>
                            )}
                        </div>
                        <div className="text-xs bg-blue-50 border border-blue-200 rounded-xl p-3 leading-relaxed">
                            💡 الصورة كتزدعى حسناب من سيرفر Snacky، يقدر يخرج عليها cache كل
                            24 ساعة. إذا ما بانتش الصورة الجديدة فبلاصة ما، آعمل "Hard refresh"
                            (Ctrl+Shift+R).
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
