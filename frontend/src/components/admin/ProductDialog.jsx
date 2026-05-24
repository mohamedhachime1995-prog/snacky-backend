import { useEffect, useState, useRef } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "../ui/select";
import { Switch } from "../ui/switch";
import { Loader2, X, Plus, Upload, Image as ImageIcon, Images } from "lucide-react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { toast } from "sonner";

const CATEGORIES = ["طاكوس", "ساندويتش", "باستيشيو", "مشروبات"];

const EMPTY = {
    name: "",
    description: "",
    price: "",
    category: "طاكوس",
    image_url: "",
    requires_sauce: false,
    sauces: [],
};

export default function ProductDialog({ open, onOpenChange, product, onSaved }) {
    const [form, setForm] = useState(EMPTY);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [newSauce, setNewSauce] = useState("");
    const [galleryOpen, setGalleryOpen] = useState(false);
    const [gallery, setGallery] = useState([]);
    const [loadingGallery, setLoadingGallery] = useState(false);
    const fileInputRef = useRef(null);
    const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

    const loadGallery = async () => {
        setLoadingGallery(true);
        try {
            const { data } = await api.get("/admin/files");
            setGallery(data);
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail) || "فشل تحميل المعرض");
        } finally {
            setLoadingGallery(false);
        }
    };

    const openGallery = () => {
        setGalleryOpen(true);
        loadGallery();
    };

    const pickFromGallery = (url) => {
        change("image_url", `${BACKEND_URL}${url}`);
        setGalleryOpen(false);
        toast.success("تم اختيار الصورة");
    };

    useEffect(() => {
        if (open) {
            if (product) {
                setForm({
                    name: product.name || "",
                    description: product.description || "",
                    price: String(product.price ?? ""),
                    category: product.category || "طاكوس",
                    image_url: product.image_url || "",
                    requires_sauce: !!product.requires_sauce,
                    sauces: product.sauces || [],
                });
            } else {
                setForm(EMPTY);
            }
            setNewSauce("");
        }
    }, [open, product]);

    const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));

    const addSauce = () => {
        const v = newSauce.trim();
        if (!v) return;
        if (form.sauces.includes(v)) {
            toast.error("هذا الصوص موجود بالفعل");
            return;
        }
        change("sauces", [...form.sauces, v]);
        setNewSauce("");
    };

    const removeSauce = (s) => change("sauces", form.sauces.filter((x) => x !== s));

    const handleFileUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            toast.error("الملف المختار ليس صورة");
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
            const { data } = await api.post("/admin/upload-image", fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            // Use the absolute URL so backend serves it
            const fullUrl = `${BACKEND_URL}${data.url}`;
            change("image_url", fullUrl);
            toast.success("تم رفع الصورة");
        } catch (err) {
            toast.error(formatApiErrorDetail(err.response?.data?.detail) || "فشل الرفع");
        } finally {
            setUploading(false);
            // Reset input so the same file can be re-selected if needed
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const handleSave = async () => {
        if (!form.name?.trim()) {
            toast.error("الاسم إجباري");
            return;
        }
        if (!form.price) {
            toast.error("السعر إجباري");
            return;
        }
        const priceNum = parseFloat(form.price);
        if (Number.isNaN(priceNum) || priceNum < 0) {
            toast.error("السعر غير صالح");
            return;
        }
        // Image is optional - use a placeholder if missing
        const imageUrl = form.image_url?.trim() ||
            "https://images.unsplash.com/photo-1565958011703-44f9829ba187?w=600&q=80";

        const payload = {
            name: form.name.trim(),
            description: form.description?.trim() || "",
            price: priceNum,
            category: form.category,
            image_url: imageUrl,
            requires_sauce: !!form.requires_sauce,
            sauces: form.requires_sauce ? form.sauces : [],
        };
        setSaving(true);
        try {
            if (product) {
                await api.put(`/admin/products/${product.id}`, payload);
                toast.success("تم تحديث المنتج");
            } else {
                await api.post("/admin/products", payload);
                toast.success("تمت إضافة المنتج");
            }
            onOpenChange(false);
            onSaved?.();
        } catch (e) {
            const msg = formatApiErrorDetail(e.response?.data?.detail) || e.message || "فشل الحفظ";
            toast.error(msg);
            console.error("Save product error:", e.response?.data || e);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                data-testid="product-dialog"
                dir="rtl"
                className="sm:max-w-lg rounded-3xl border-2 border-orange-100 max-h-[90vh] overflow-y-auto"
            >
                <DialogHeader className="text-right">
                    <DialogTitle className="text-xl font-black">
                        {product ? "تعديل المنتج" : "إضافة منتج جديد"}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div>
                        <Label className="font-bold text-sm mb-1.5">الاسم *</Label>
                        <Input
                            data-testid="product-form-name"
                            value={form.name}
                            onChange={(e) => change("name", e.target.value)}
                            placeholder="مثال: طاكوس ميكس"
                            className="rounded-xl border-2 h-11"
                        />
                    </div>

                    <div>
                        <Label className="font-bold text-sm mb-1.5">الوصف</Label>
                        <Textarea
                            data-testid="product-form-description"
                            value={form.description}
                            onChange={(e) => change("description", e.target.value)}
                            placeholder="وصف قصير"
                            className="rounded-xl border-2 min-h-[70px] resize-none"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <Label className="font-bold text-sm mb-1.5">السعر (درهم) *</Label>
                            <Input
                                data-testid="product-form-price"
                                type="number"
                                step="0.5"
                                min="0"
                                value={form.price}
                                onChange={(e) => change("price", e.target.value)}
                                placeholder="35"
                                className="rounded-xl border-2 h-11"
                                dir="ltr"
                            />
                        </div>
                        <div>
                            <Label className="font-bold text-sm mb-1.5">القسم *</Label>
                            <Select value={form.category} onValueChange={(v) => change("category", v)}>
                                <SelectTrigger
                                    data-testid="product-form-category"
                                    className="rounded-xl border-2 h-11"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {CATEGORIES.map((c) => (
                                        <SelectItem key={c} value={c} data-testid={`product-form-category-${c}`}>
                                            {c}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div>
                        <Label className="font-bold text-sm mb-1.5">صورة المنتج *</Label>

                        {/* Upload from device */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/webp,image/gif"
                            onChange={handleFileUpload}
                            className="hidden"
                            data-testid="product-form-file-input"
                        />
                        <div className="flex gap-2 mb-2">
                            <Button
                                type="button"
                                data-testid="product-form-upload-btn"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className="flex-1 rounded-xl h-11 bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold"
                            >
                                {uploading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                        جاري الرفع...
                                    </>
                                ) : (
                                    <>
                                        <Upload className="h-4 w-4 ml-2" />
                                        رفع من الحاسوب
                                    </>
                                )}
                            </Button>
                            <Button
                                type="button"
                                data-testid="product-form-gallery-btn"
                                onClick={openGallery}
                                variant="outline"
                                className="rounded-xl h-11 px-4 border-2 border-snacky-orange/40 text-snacky-orange hover:bg-orange-50 font-bold"
                            >
                                <Images className="h-4 w-4 ml-1" />
                                المعرض
                            </Button>
                            {form.image_url && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => change("image_url", "")}
                                    className="rounded-xl h-11 px-3 border-2"
                                    aria-label="مسح"
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            )}
                        </div>

                        {/* Or paste URL */}
                        <div className="relative">
                            <Input
                                data-testid="product-form-image-url"
                                value={form.image_url}
                                onChange={(e) => change("image_url", e.target.value)}
                                placeholder="أو ألصق رابط الصورة هنا..."
                                className="rounded-xl border-2 h-11 pr-10"
                                dir="ltr"
                            />
                            <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        </div>

                        {form.image_url && (
                            <img
                                src={form.image_url}
                                alt="معاينة"
                                className="mt-2 h-40 w-full object-cover rounded-xl border border-orange-100"
                                onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                }}
                            />
                        )}
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                            JPG، PNG، WEBP أو GIF · الحد الأقصى 5 ميجابايت
                        </p>
                    </div>

                    <div className="flex items-center justify-between bg-orange-50 rounded-2xl p-3">
                        <div>
                            <div className="font-bold text-sm">يحتاج اختيار صوص</div>
                            <div className="text-xs text-muted-foreground">
                                مثل الطاكوس
                            </div>
                        </div>
                        <Switch
                            data-testid="product-form-requires-sauce"
                            checked={form.requires_sauce}
                            onCheckedChange={(v) => change("requires_sauce", v)}
                        />
                    </div>

                    {form.requires_sauce && (
                        <div data-testid="product-form-sauces-section">
                            <Label className="font-bold text-sm mb-1.5">الصوصات</Label>
                            <div className="flex gap-2 mb-2">
                                <Input
                                    data-testid="product-form-new-sauce"
                                    value={newSauce}
                                    onChange={(e) => setNewSauce(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            addSauce();
                                        }
                                    }}
                                    placeholder="مثال: صوص الجبن"
                                    className="rounded-xl border-2 h-10 flex-1"
                                />
                                <Button
                                    data-testid="product-form-add-sauce-btn"
                                    type="button"
                                    onClick={addSauce}
                                    className="rounded-full h-10 px-4 bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold"
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {form.sauces.map((s) => (
                                    <span
                                        key={s}
                                        data-testid={`product-form-sauce-${s}`}
                                        className="inline-flex items-center gap-1 bg-orange-100 text-snacky-orange-dark rounded-full px-3 py-1 text-xs font-bold"
                                    >
                                        {s}
                                        <button
                                            type="button"
                                            onClick={() => removeSauce(s)}
                                            className="hover:bg-snacky-red hover:text-white rounded-full p-0.5 transition-colors"
                                        >
                                            <X className="h-3 w-3" />
                                        </button>
                                    </span>
                                ))}
                                {form.sauces.length === 0 && (
                                    <span className="text-xs text-muted-foreground">
                                        لا توجد صوصات بعد
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2 sm:gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        className="rounded-full font-bold"
                    >
                        إلغاء
                    </Button>
                    <Button
                        data-testid="product-form-save-btn"
                        onClick={handleSave}
                        disabled={saving}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold"
                    >
                        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "حفظ"}
                    </Button>
                </DialogFooter>
            </DialogContent>

            {/* Gallery Picker */}
            <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
                <DialogContent
                    data-testid="gallery-dialog"
                    dir="rtl"
                    className="sm:max-w-2xl rounded-3xl border-2 border-orange-100 max-h-[85vh] overflow-y-auto"
                >
                    <DialogHeader className="text-right">
                        <DialogTitle className="text-xl font-black flex items-center gap-2">
                            <Images className="h-5 w-5 text-snacky-orange" />
                            معرض الصور المرفوعة
                        </DialogTitle>
                        <p className="text-sm text-muted-foreground">
                            كليكي على أي صورة لاختيارها
                        </p>
                    </DialogHeader>
                    {loadingGallery ? (
                        <div className="flex justify-center py-10">
                            <Loader2 className="h-8 w-8 animate-spin text-snacky-orange" />
                        </div>
                    ) : gallery.length === 0 ? (
                        <div className="text-center py-10 text-muted-foreground">
                            لا توجد صور مرفوعة بعد
                        </div>
                    ) : (
                        <div
                            data-testid="gallery-grid"
                            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
                        >
                            {gallery.map((f) => (
                                <button
                                    type="button"
                                    key={f.id}
                                    data-testid={`gallery-item-${f.id}`}
                                    onClick={() => pickFromGallery(f.url)}
                                    className="group relative aspect-square rounded-2xl overflow-hidden border-2 border-orange-100 hover:border-snacky-orange transition-all hover:scale-[1.03] hover:shadow-lg"
                                >
                                    <img
                                        src={`${BACKEND_URL}${f.url}`}
                                        alt={f.original_filename || "صورة"}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            e.currentTarget.style.display = "none";
                                        }}
                                    />
                                    <div className="absolute inset-0 bg-snacky-orange/0 group-hover:bg-snacky-orange/20 transition-colors" />
                                </button>
                            ))}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </Dialog>
    );
}
