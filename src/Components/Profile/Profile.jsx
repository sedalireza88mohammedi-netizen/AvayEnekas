import { useState, useEffect, useRef, useCallback } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import "./profile.css"
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { library } from '@fortawesome/fontawesome-svg-core';
import { faBell, faExclamation, faHeart, faLocationDot, faPlus, faShoppingCart, faUser, faChevronDown, faArrowRightFromBracket, faTrash, faStar, faTrashCan, faUserTie, faCheckDouble, faReceipt, faBox, faRotateRight, faPrint } from '@fortawesome/free-solid-svg-icons';
import { isLoggedIn, clearAuth, getPhone } from "../../auth";
import {
  getProfile, updateProfile, getMyOrders, getFavorites, removeFavorite,
  getAddresses, addAddress, setDefaultAddress, deleteAddress, getMyMessages,
  getSiteSettings,
} from "../../api";
import SafeImg from "../../SafeImg";
import { useCartStore } from "../../cartStore";
import InvoiceStamp from "../Invoice/InvoiceStamp";

library.add(faShoppingCart, faHeart, faBell, faLocationDot, faUser, faExclamation, faChevronDown, faArrowRightFromBracket, faTrash, faStar, faTrashCan, faUserTie, faCheckDouble, faReceipt);

const toPersianDigits = (num) =>
  (num || 0).toString().replace(/\d/g, (x) => '۰۱۲۳۴۵۶۷۸۹'[x]);

const formatPrice = (price) =>
  (price || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function formatJalali(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return toPersianDigits(
      d.toLocaleDateString('fa-IR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    );
  } catch {
    return "";
  }
}

/** تاریخ سفارش در بک‌اند گاهی شمسی متنی (۱۴۰۴/۰۵/۲۰) و گاهی ISO است. */
function formatOrderDate(order) {
  if (!order) return "—";
  const raw = String(order.date || "").trim();
  if (/^[0-9]{4}\/[0-9]{1,2}\/[0-9]{1,2}$/.test(raw)) return toPersianDigits(raw);
  return formatJalali(order.created_at || raw) || toPersianDigits(raw) || "—";
}

function EmptyState({ message }) {
  return (
    <h2 className="Nothing">
      <FontAwesomeIcon icon={faExclamation} /> {message}
    </h2>
  )
}

function InvoiceView({ order, onBack }) {
  const { addToCart } = useCartStore()
  const [reorderBusy, setReorderBusy] = useState(false)
  const [reorderNote, setReorderNote] = useState("")
  const [store, setStore] = useState(null)

  useEffect(() => {
    let alive = true
    getSiteSettings().then((data) => {
      if (alive) setStore(data)
    })
    return () => { alive = false }
  }, [])

  const items = Array.isArray(order.order_items)
    ? order.order_items
    : Array.isArray(order.line_items)
      ? order.line_items
      : []

  const rawTotal =
    Number(order.raw_total) || items.reduce((sum, it) => sum + (Number(it.subtotal) || 0), 0)
  const discount = Number(order.discount_amount) || 0
  const shipping = Number(order.shipping_cost) || 0
  const total =
    order.total != null ? Number(order.total) || 0 : Math.max(0, rawTotal + shipping - discount)

  const storeTitle = store?.title || "آوای انعکاس"
  const storePhone = store?.phone_support || "۰۹۰۲۷۷۴۱۶۵۳"
  const storeEmail = store?.email_support || ""
  const storeAddress = store?.address || ""
  const paymentText =
    typeof order.payment === "string"
      ? order.payment
      : order.payment?.status || order.payment?.title || "—"

  const handlePrint = () => {
    document.body.classList.add("printing-buyer-invoice")
    const cleanup = () => {
      document.body.classList.remove("printing-buyer-invoice")
      window.removeEventListener("afterprint", cleanup)
    }
    window.addEventListener("afterprint", cleanup)
    window.print()
    window.setTimeout(cleanup, 1500)
  }

  const handleReorder = async () => {
    const rows = items.filter((it) => it.product && (Number(it.quantity) || 0) > 0)
    if (!rows.length) {
      setReorderNote("برای این سفارش امکان خرید مجدد وجود ندارد.")
      return
    }
    setReorderBusy(true)
    setReorderNote("")
    try {
      for (const it of rows) {
        await addToCart(
          { id: it.product, price: Number(it.price) || 0, title: it.product_name || "", image: "" },
          Number(it.quantity) || 1
        )
      }
      setReorderNote("success")
    } catch {
      setReorderNote("افزودن کالاها به سبد انجام نشد؛ دوباره تلاش کنید.")
    } finally {
      setReorderBusy(false)
    }
  }

  return (
    <div className="InvoiceView">
      <div className="InvoiceTop no-print">
        <h3 className="TitleOptions"><FontAwesomeIcon icon={faReceipt} /> فاکتور سفارش {order.id}</h3>
        <div className="InvoiceTopActions">
          <button type="button" className="InvoicePrintBtn" onClick={handlePrint}>
            <FontAwesomeIcon icon={faPrint} /> دانلود PDF / چاپ
          </button>
          <button type="button" className="InvoiceBack" onClick={onBack}>
            بازگشت به سفارش‌ها
          </button>
        </div>
      </div>
      <h6 className="LineOrder no-print"></h6>

      <div className="InvoiceBrand">
        <img className="InvoiceLogo" src="/Images/Logo.jpg" alt={storeTitle} loading="lazy" decoding="async" />
        <div className="InvoiceBrandText">
          <h2>{storeTitle}</h2>
          <p className="InvoiceBrandTagline">فروشگاه تخصصی تجهیزات صوتی، تصویری و نورپردازی</p>
          <p className="InvoiceBrandContact" dir="ltr">
            {toPersianDigits(storePhone)}
            {storeEmail ? ` · ${storeEmail}` : ""}
          </p>
          {storeAddress ? <p className="InvoiceBrandContact">{storeAddress}</p> : null}
        </div>
        <div className="InvoiceMeta">
          <span className="InvoiceMetaBadge">فاکتور رسمی فروش</span>
          <p><span>شماره فاکتور</span><b dir="ltr">{order.id}</b></p>
          <p><span>تاریخ صدور</span><b>{formatOrderDate(order)}</b></p>
        </div>
      </div>

      <div className="InvoiceStatusStrip">
        <div>
          <span>وضعیت سفارش</span>
          <strong className={order.status === "لغو شده" ? "InvoiceBadgeBad" : "InvoiceBadgeOk"}>{order.status || "—"}</strong>
        </div>
        <div>
          <span>وضعیت پرداخت</span>
          <strong>{paymentText}</strong>
        </div>
        <div>
          <span>روش ارسال</span>
          <strong>{order.shipping_method || "—"}</strong>
        </div>
        <div>
          <span>کد رهگیری مرسوله</span>
          <strong dir="ltr">{order.tracking_code || "—"}</strong>
        </div>
      </div>

      <div className="InvoiceBlock">
        <h4 className="InvoiceBlockTitle">اطلاعات خریدار</h4>
        <div className="InvoiceGrid2">
          <div className="InvoiceRow"><span>نام و نام خانوادگی</span><strong>{order.customer || "—"}</strong></div>
          <div className="InvoiceRow"><span>شماره تماس</span><strong dir="ltr">{order.phone || "—"}</strong></div>
          <div className="InvoiceRow"><span>ایمیل</span><strong dir="ltr">{order.email || "—"}</strong></div>
          <div className="InvoiceRow"><span>نحوه پرداخت</span><strong>{paymentText}</strong></div>
        </div>
        {order.address ? (
          <div className="InvoiceRow InvoiceRowBlock"><span>نشانی تحویل</span><strong>{order.address}</strong></div>
        ) : null}
        {order.customer_notes ? (
          <div className="InvoiceRow InvoiceRowBlock"><span>توضیحات خریدار</span><strong>{order.customer_notes}</strong></div>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="InvoiceBlock">
          <h4 className="InvoiceBlockTitle">اقلام سفارش ({toPersianDigits(items.length)} ردیف)</h4>
          <div className="InvoiceTableWrap">
            <table className="InvoiceTable">
              <thead>
                <tr>
                  <th>#</th>
                  <th>شرح کالا</th>
                  <th>تعداد</th>
                  <th>قیمت واحد (تومان)</th>
                  <th>مبلغ کل (تومان)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, i) => {
                  const name = item.product_name || item.name || "کالا";
                  return (
                    <tr key={item.id ?? i}>
                      <td className="InvoiceNumCell">{toPersianDigits(i + 1)}</td>
                      <td className="InvoiceNameCell">
                        {item.product ? (
                          <Link to={`/Product/${item.product}`} className="InvoiceItemName">{name}</Link>
                        ) : (
                          <span className="InvoiceItemName">{name}</span>
                        )}
                        {item.variant_title ? (
                          <span className="InvoiceVariant">{item.variant_title}</span>
                        ) : null}
                      </td>
                      <td className="InvoiceNumCell">{toPersianDigits(item.quantity)}</td>
                      <td className="InvoiceNumCell">{toPersianDigits(formatPrice(item.price))}</td>
                      <td className="InvoiceNumCell">{toPersianDigits(formatPrice(item.subtotal ?? (Number(item.price) || 0) * (Number(item.quantity) || 0)))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="InvoiceTotalBlock">
            <div className="InvoiceRow">
              <span>جمع کالاها</span>
              <strong>{toPersianDigits(formatPrice(rawTotal))} تومان</strong>
            </div>
            {discount > 0 && (
              <div className="InvoiceRow InvoiceDiscountRow">
                <span>تخفیف{order.coupon_code ? ` (${order.coupon_code})` : ""}</span>
                <strong>− {toPersianDigits(formatPrice(discount))} تومان</strong>
              </div>
            )}
            <div className="InvoiceRow">
              <span>هزینه ارسال</span>
              <strong>{shipping > 0 ? `${toPersianDigits(formatPrice(shipping))} تومان` : "رایگان"}</strong>
            </div>
            <div className="InvoiceTotalRow">
              <span>مبلغ قابل پرداخت</span>
              <strong>{toPersianDigits(formatPrice(total))} تومان</strong>
            </div>
          </div>

          <div className="InvoiceActions no-print">
            <button
              type="button"
              className="InvoiceReorder"
              onClick={handleReorder}
              disabled={reorderBusy}
            >
              <FontAwesomeIcon icon={faRotateRight} spin={reorderBusy} />
              {reorderBusy ? "در حال افزودن..." : "خرید مجدد"}
            </button>
            {reorderNote === "success" ? (
              <span className="InvoiceReorderOk">
                کالاها به سبد اضافه شد. <Link to="/Cart">مشاهده سبد خرید</Link>
              </span>
            ) : reorderNote ? (
              <span className="InvoiceReorderErr">{reorderNote}</span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="InvoiceBlock">
          <h4 className="InvoiceBlockTitle">اقلام سفارش</h4>
          <p className="muted">هیچ ردیفی برای این سفارش ثبت نشده است ({toPersianDigits(order.items || 0)} قلم کالا).</p>
        </div>
      )}

      <InvoiceStamp order={order} />

      <p className="InvoiceFootnote">
        این فاکتور به صورت خودکار توسط سامانهٔ {storeTitle} صادر شده است. برای استعلام
        اصالت، از کد و QR بالا استفاده کنید. مبلغ نهایی بر اساس اطلاعات ثبت‌شده در سایت است.
      </p>
    </div>
  )
}

const ORDER_STATUS_LIST = [
  { key: "InProgress", label: "جاری", emptyMessage: "هنوز هیچ سفارش جاری‌ای ندارید" },
  { key: "Delivered", label: "تحویل شده", emptyMessage: "هنوز هیچ سفارشی تحویل داده نشده" },
  { key: "Returned", label: "مرجوع شده", emptyMessage: "هنوز هیچ سفارشی مرجوع نشده" },
  { key: "Canceled", label: "لغو شده", emptyMessage: "هنوز هیچ سفارشی لغو نشده" },
]

function Profile() {
  const [page, setPage] = useState("Profile")
  const [activeOrderOption, setActiveOrderOption] = useState("InProgress")
  const [selectedOrder, setSelectedOrder] = useState(null)

  const [orders, setOrders] = useState({
    InProgress: [], Delivered: [], Returned: [], Canceled: [],
  })
  const [interestedList, setInterestedList] = useState([])
  const [messages, setMessages] = useState([])
  const [addresses, setAddresses] = useState([])
  const [profile, setProfile] = useState({
    NameAndFamily: "", BirthDate: "", IdCard: "", Email: "", Number: "", gender: "",
    IsAdmin: false, IsBlocked: false,
  })
  const [newAddress, setNewAddress] = useState({ title: "", address: "", postal_code: "" })
  const [showAddAddress, setShowAddAddress] = useState(false)
  const logged = isLoggedIn()
  // کاربر مهمان نیازی به حالت «در حال بارگذاری» ندارد.
  const [loading, setLoading] = useState(logged)

  const [formData, setFormData] = useState({
    NameAndFamily: "",
    BirthDate: "",
    IdCard: "",
    Email: "",
    Number: ""
  });

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // مدیریت با پرچم بک‌اند تعیین می‌شود، نه با نام نمایشی کاربر
  const isAdmin = Boolean(profile.IsAdmin);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [selectedGender, setSelectedGender] = useState({ label: "لطفاً انتخاب کنید", value: "" });
  const dropdownRef = useRef(null);

  const currentOrders = orders[activeOrderOption] || []
  const currentOrderConfig = ORDER_STATUS_LIST.find(o => o.key === activeOrderOption)

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { markOneMessageRead, favorites } = useCartStore();
  const favBootRef = useRef(false);

  const reloadFavorites = useCallback(async () => {
    const favs = await getFavorites().catch(() => []);
    setInterestedList(favs);
  }, []);

  const reloadMessages = useCallback(async () => {
    const msgs = await getMyMessages().catch(() => []);
    setMessages(msgs || []);
  }, []);

  useEffect(() => {
    if (!logged) return;
    if (!favBootRef.current) {
      favBootRef.current = true;
      return;
    }
    reloadFavorites();
  }, [favorites, logged, reloadFavorites]);

  const allMessagesRead = messages.length > 0 && messages.every((m) => m.is_read);

  const openMessage = (msg) => {
    if (!msg.is_read) {
      markOneMessageRead(msg.id);
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, is_read: true } : m)));
    }
  };

  const markAllMessages = () => {
    messages.forEach((m) => {
      if (!m.is_read) markOneMessageRead(m.id);
    });
    setMessages((prev) => prev.map((m) => ({ ...m, is_read: true })));
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (searchParams.get("tab") === "messages") setPage("Messages");
  }, [searchParams]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!logged) return;
    let active = true;

    const load = async () => {
      try {
        const [prof, ords, favs, addrs, msgs] = await Promise.all([
          getProfile().catch(() => ({})),
          getMyOrders().catch(() => ({ InProgress: [], Delivered: [], Returned: [], Canceled: [] })),
          getFavorites().catch(() => []),
          getAddresses().catch(() => []),
          getMyMessages().catch(() => []),
        ]);
        if (!active) return;
        if (prof && prof.NameAndFamily) {
          setFormData({
            NameAndFamily: prof.NameAndFamily || "",
            BirthDate: prof.BirthDate || "",
            IdCard: prof.IdCard || "",
            Email: prof.Email || "",
            Number: prof.Number || "",
          });
          setProfile(prof);
          if (prof.gender) setSelectedGender({ label: prof.gender === "Male" ? "مرد" : prof.gender === "Female" ? "زن" : prof.gender, value: prof.gender });
        }
        setOrders(ords || { InProgress: [], Delivered: [], Returned: [], Canceled: [] });
        setInterestedList(favs || []);
        setAddresses(addrs || []);
        setMessages(msgs || []);
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => { active = false; };
  }, [logged]);

  const handleSelectOption = (label, value) => {
    setSelectedGender({ label, value });
    setIsDropdownOpen(false);
    setErrorMessage("");
    setFieldErrors((prev) => ({ ...prev, gender: "" }));
  };

  const handleChange = (e) => {
    const name = e.target.name;
    setFormData({
      ...formData,
      [name]: e.target.value
    });
    setErrorMessage("");
    setFieldErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSubmitProfile = async (e) => {
    e.preventDefault();

    const errors = {};
    if (!formData.NameAndFamily.trim()) errors.NameAndFamily = "نام و نام خانوادگی الزامی است.";
    if (!formData.BirthDate.trim()) errors.BirthDate = "تاریخ تولد الزامی است.";
    if (!selectedGender.value) errors.gender = "جنسیت را انتخاب کنید.";
    if (!formData.IdCard.trim()) {
      errors.IdCard = "کد ملی الزامی است.";
    } else if (!/^\d{10}$/.test(String(formData.IdCard).trim())) {
      errors.IdCard = "کد ملی باید ۱۰ رقم باشد.";
    }
    if (!formData.Number.trim()) {
      errors.Number = "شماره تلفن الزامی است.";
    } else if (String(formData.Number).replace(/[^0-9]/g, "").length < 11) {
      errors.Number = "شماره تلفن باید حداقل ۱۱ رقم باشد.";
    }
    if (formData.Email.trim()) {
      const mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.Email.trim());
      if (!mailOk) errors.Email = "ایمیل واردشده صحیح نیست.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setErrorMessage("لطفاً خطاهای مشخص‌شده را اصلاح کنید.");
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");
    const finalData = {
      ...formData,
      gender: selectedGender.value
    };

    try {
      await updateProfile(finalData);
      setProfile((prev) => ({ ...prev, ...finalData }));
      setSuccessMessage("اطلاعات پروفایل با موفقیت ثبت شد!");
    } catch {
      setErrorMessage("در ذخیره‌سازی اطلاعات خطایی رخ داد. دوباره تلاش کنید.");
    }
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const handleLogout = () => {
    clearAuth();
    navigate("/");
  };

  const openInterestedTab = () => {
    setPage("Interested");
    // بعد از افزودن محصول از صفحه‌ی محصول، لیست را تازه از سرور می‌خوانیم
    // تا حتی در صورت هم‌زمان بودن درخواست‌ها، محصول جدید نمایش داده شود.
    reloadFavorites();
  };

  const openMessagesTab = () => {
    setPage("Messages");
    reloadMessages();
  };

  const handleRemoveFavorite = async (productId) => {
    await removeFavorite(productId).catch(() => {});
    reloadFavorites();
  };

  const handleSubmitAddress = async (e) => {
    e.preventDefault();
    if (!newAddress.title.trim() || !newAddress.address.trim()) {
      setErrorMessage("عنوان و متن آدرس الزامی است.");
      return;
    }
    setErrorMessage("");
    try {
      const saved = await addAddress(newAddress);
      const addrs = await getAddresses().catch(() => []);
      setAddresses(addrs);
      setNewAddress({ title: "", address: "", postal_code: "" });
      setShowAddAddress(false);
      setSuccessMessage(saved && saved.id ? "آدرس جدید ذخیره شد." : "آدرس ذخیره شد.");
      setTimeout(() => setSuccessMessage(""), 3500);
    } catch (err) {
      const msg = err && err.message ? err.message : "";
      setErrorMessage(msg || "ذخیره آدرس انجام نشد؛ دوباره تلاش کنید.");
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      await deleteAddress(id);
      setAddresses(await getAddresses().catch(() => []));
    } catch {
      setErrorMessage("حذف آدرس انجام نشد؛ دوباره تلاش کنید.");
    }
  };

  const handleDefaultAddress = async (id) => {
    try {
      await setDefaultAddress(id);
      setAddresses(await getAddresses().catch(() => []));
    } catch {
      setErrorMessage("انتخاب آدرس پیشفرض انجام نشد؛ دوباره تلاش کنید.");
    }
  };

  if (loading) {
    return (
      <div className="ContaimerAllPro">
        <div className="ProContainer">
          <h2 className="Nothing">در حال بارگذاری...</h2>
        </div>
      </div>
    );
  }

  if (!logged) {
    return (
      <div className="ContaimerAllPro">
        <div className="ProContainer">
          <h2 className="Nothing">برای مشاهده حساب کاربری وارد شوید</h2>
          <div className="AddAddresContaner">
            <Link to="/LogIn/SinUp" className="SubmitProfileBtn">ورود / ثبت‌نام</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ContaimerAllPro">
      <div className="SideBar">
        <SafeImg className="AccountImage" src="/Images/AccountImage.jpg" alt="تصویر حساب کاربری" />
        <div className="subjects">
          <h3>{profile.NameAndFamily || "کاربر آوای انعکاس"}</h3>
          <h4>{profile.Number || getPhone() || ""}</h4>
        </div>

        <div className="Options">
          <button onClick={() => setPage("Orders")} className={page === "Orders" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faShoppingCart} /> سفارش‌ها
          </button>
          <h6 className="LinePro"></h6>

          <button onClick={openInterestedTab} className={page === "Interested" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faHeart} /> علاقه‌مندی‌ها
          </button>
          <h6 className="LinePro"></h6>

          <button onClick={openMessagesTab} className={page === "Messages" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faBell} /> پیام‌ها
          </button>
          <h6 className="LinePro"></h6>

          <button onClick={() => setPage("Address")} className={page === "Address" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faLocationDot} /> آدرس‌ها
          </button>
          <h6 className="LinePro"></h6>

          <button onClick={() => setPage("Profile")} className={page === "Profile" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faUser} /> پروفایل
          </button>
          <button onClick={() => setPage("OutUser")} className={page === "OutUser" ? "sideBar-active" : "OptionBtn"}>
            <FontAwesomeIcon icon={faArrowRightFromBracket} /> خروج از حساب کاربری
          </button>
        </div>
      </div>

      <div id="ProContainer" className="ProContainer">
        {page === "OutUser" && (<>
          <h2 className="OutUserTitle">از حساب کاربری خارج می‌شوید؟</h2>
          <h3 className="OutUseDeatelse">با خروج از حساب کاربری، به سبد خرید فعلی‌تان دسترسی نخواهید داشت. هروقت بخواهید می‌توانید مجددا وارد شوید و خریدتان را ادامه دهید.</h3>
          <h6 className="LineOrder"></h6>
          <button className="OutUserBtn" onClick={handleLogout}>خروج از حساب کاربری</button>
        </>
        )}
        {page === "Orders" && (
          <>
            {selectedOrder ? (
              <InvoiceView order={selectedOrder} onBack={() => setSelectedOrder(null)} />
            ) : (
              <>
                <h2 className="TitleOptions"><FontAwesomeIcon icon={faShoppingCart} /> تاریخچه سفارشات</h2>
                <div className="optionsOrders">
                  {ORDER_STATUS_LIST.map(status => (
                    <h3
                      key={status.key}
                      onClick={() => setActiveOrderOption(status.key)}
                      className={activeOrderOption === status.key ? "Option-Active" : "statusOptionOrders"}
                    >
                      {status.label}
                    </h3>
                  ))}
                </div>
                <h6 className="LineOrder"></h6>

                {currentOrders.length > 0 ? (
                  <div className="OrdersList">
                    {currentOrders.map(order => (
                      <div key={order.id} className="OrderCard">
                        <div className="OrderCardHead">
                          <strong>کد پیگیری: {order.id}</strong>
                          <span className="OrderCardDate">{formatOrderDate(order)}</span>
                        </div>
                        <div className="OrderCardRows">
                          <span>تعداد اقلام: {toPersianDigits(order.items || 0)}</span>
                          <span>مبلغ: {toPersianDigits(formatPrice(order.total))} تومان</span>
                          {Number(order.discount_amount) > 0 && (
                            <span className="OrderCardDiscount">
                              تخفیف: {toPersianDigits(formatPrice(order.discount_amount))} تومان
                            </span>
                          )}
                          <span className={order.status === "لغو شده" ? "OrderBadgeBad" : "OrderBadge"}>{order.status}</span>
                        </div>
                        <span className="OrderCardPayment">پرداخت: {order.payment || "—"}</span>
                        <button type="button" className="OrderCardDetails" onClick={() => setSelectedOrder(order)}>
                          <FontAwesomeIcon icon={faReceipt} /> مشاهده فاکتور
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState message={currentOrderConfig?.emptyMessage} />
                )}
              </>
            )}
          </>
        )}

        {page === "Interested" && (
          <>
            <h2 className="TitleOptions"><FontAwesomeIcon icon={faHeart} /> لیست علاقه‌مندی‌ها</h2>
            <h6 className="LineOrder"></h6>
            {interestedList.length > 0 ? (
              <div className="InterestedList">
                {interestedList.map(item => (
                  <div key={item.id} className="InterestedCard">
                    <Link to={`/Product/${item.id}`} className="InterestedCardImg">
                      <SafeImg src={item.image} alt={item.title} width="80" height="80" />
                    </Link>
                    <div className="InterestedCardInfo">
                      <Link to={`/Product/${item.id}`} className="InterestedCardTitle">{item.title}</Link>
                      <span className="InterestedCardPrice">{toPersianDigits(formatPrice(item.price))} تومان</span>
                    </div>
                    <button className="InterestedCardRemove" onClick={() => handleRemoveFavorite(item.id)} aria-label="حذف از علاقه‌مندی‌ها">
                      <FontAwesomeIcon icon={faTrashCan} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="هنوز هیچ محصولی به علاقه‌مندی‌ها اضافه نکرده‌اید" />
            )}
          </>
        )}

        {page === "Messages" && (
          <>
            <div className="ProfileMsgHead">
              <h2 className="TitleOptions"><FontAwesomeIcon icon={faBell} /> پیام‌ها</h2>
              {!allMessagesRead && messages.length > 0 && (
                <button type="button" className="ProfileMsgMarkAll" onClick={markAllMessages}>
                  <FontAwesomeIcon icon={faCheckDouble} /> علامت‌گذاری همه
                </button>
              )}
            </div>
            <h6 className="LineOrder"></h6>
            {messages.length > 0 ? (
              <div className="MessagesList">
                {messages.map(msg => (
                  <button
                    key={msg.id}
                    type="button"
                    className={`MessageCard${msg.is_read ? " is-read" : ""}`}
                    onClick={() => openMessage(msg)}
                  >
                    <span className="MessageCardDot"></span>
                    <span className="MessageCardContent">
                      <span className="MessageCardText">{msg.text}</span>
                      <span className="MessageCardDate">{formatJalali(msg.created_at)}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState message="پیامی برای نمایش وجود ندارد" />
            )}
          </>
        )}

        {page === "Address" && (
          <>
            <h2 className="TitleOptions"><FontAwesomeIcon icon={faLocationDot} /> آدرس‌ها</h2>
            <h6 className="LineOrder"></h6>
            {successMessage && <div className="form-success-msg">{successMessage}</div>}
            {errorMessage && !showAddAddress && <div className="form-error-msg">{errorMessage}</div>}
            {addresses.length > 0 ? (
              <div className="AddressList">
                {addresses.map(addr => (
                  <div key={addr.id} className={`AddressCard ${addr.is_default ? "AddressCardDefault" : ""}`}>
                    <div className="AddressCardInfo">
                      <strong>{addr.title}</strong>
                      {addr.is_default && <span className="AddressBadge">آدرس پیش‌فرض</span>}
                      <p>{addr.address}</p>
                      {addr.postal_code && <span className="AddressPostal">{addr.postal_code}</span>}
                    </div>
                    <div className="AddressCardActions">
                      {!addr.is_default && (
                        <button onClick={() => handleDefaultAddress(addr.id)}>انتخاب پیش‌فرض</button>
                      )}
                      <button className="AddressCardDelete" onClick={() => handleDeleteAddress(addr.id)}>
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message="هنوز آدرسی ثبت نکرده‌اید" />
            )}

            {showAddAddress ? (
              <form onSubmit={handleSubmitAddress} className="AddressForm">
                <input
                  placeholder="عنوان آدرس (مثلاً خانه)"
                  value={newAddress.title}
                  onChange={(e) => setNewAddress({ ...newAddress, title: e.target.value })}
                />
                <input
                  placeholder="متن آدرس"
                  value={newAddress.address}
                  onChange={(e) => setNewAddress({ ...newAddress, address: e.target.value })}
                />
                <input
                  placeholder="کد پستی (اختیاری)"
                  value={newAddress.postal_code}
                  onChange={(e) => setNewAddress({ ...newAddress, postal_code: e.target.value })}
                />
                {errorMessage && <div className="form-error-msg">{errorMessage}</div>}
                <div className="AddressFormBtns">
                  <button type="submit" className="SubmitProfileBtn">ذخیره آدرس</button>
                  <button type="button" className="OutUserBtn" onClick={() => setShowAddAddress(false)}>انصراف</button>
                </div>
              </form>
            ) : (
              <div className="AddAddresContaner">
                <h3 onClick={() => setShowAddAddress(true)}> <FontAwesomeIcon icon={faPlus} /> افزودن آدرس جدید </h3>
              </div>
            )}
          </>
        )}

        {page === "Profile" && (
          <>
            <form onSubmit={handleSubmitProfile} className="ProfileContainer">
              {isAdmin && (
                <div className="admin-welcome">
                  خوش آمدید مدیر؛ دسترسی به پنل مدیریت باز شد ✓
                </div>
              )}
              <div className="FildContainer">
                <label htmlFor="NameAndFamily">نام و نام خانوادگی</label>
                <input
                  type="text"
                  name="NameAndFamily"
                  id="NameAndFamily"
                  placeholder="سید محمد محمدی"
                  value={formData.NameAndFamily}
                  onChange={handleChange}
                  className={fieldErrors.NameAndFamily ? "input-error" : ""}
                />
                {fieldErrors.NameAndFamily && <span className="field-error">{fieldErrors.NameAndFamily}</span>}
              </div>
              <div className="FildContainer">
                <label htmlFor="BirthDate">تاریخ تولد</label>
                <input
                  type="text"
                  name="BirthDate"
                  id="BirthDate"
                  placeholder="1377/1/6"
                  value={formData.BirthDate}
                  onChange={handleChange}
                  className={fieldErrors.BirthDate ? "input-error" : ""}
                />
                {fieldErrors.BirthDate && <span className="field-error">{fieldErrors.BirthDate}</span>}
              </div>

              <div className="FildContainer" ref={dropdownRef}>
                <label>جنسیت</label>
                <div className="custom-select-wrapper">
                  <div
                    className={`custom-select-trigger ${isDropdownOpen ? 'open' : ''} ${fieldErrors.gender ? 'input-error' : ''}`}
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  >
                    <span style={{ color: selectedGender.value === "" ? "#888" : "#212121" }}>
                      {selectedGender.label}
                    </span>
                    <FontAwesomeIcon icon={faChevronDown} className={`custom-arrow ${isDropdownOpen ? 'rotate' : ''}`} />
                  </div>

                  {isDropdownOpen && (
                    <div className="custom-options">
                      <div className="custom-option" onClick={() => handleSelectOption("مرد", "Male")}>
                        مرد
                      </div>
                      <div className="custom-option" onClick={() => handleSelectOption("زن", "Female")}>
                        زن
                      </div>
                    </div>
                  )}
                </div>
                {fieldErrors.gender && <span className="field-error">{fieldErrors.gender}</span>}
              </div>

              <div className="FildContainer">
                <label htmlFor="IdCard">کد ملی</label>
                <input
                  type="number"
                  name="IdCard"
                  id="IdCard"
                  placeholder="037350854"
                  value={formData.IdCard}
                  onChange={handleChange}
                  className={fieldErrors.IdCard ? "input-error" : ""}
                />
                {fieldErrors.IdCard && <span className="field-error">{fieldErrors.IdCard}</span>}
              </div>
              <div className="FildContainer">
                <label htmlFor="Email">ایمیل</label>
                <input
                  type="email"
                  name="Email"
                  id="Email"
                  placeholder="SedMad@gmail.com"
                  value={formData.Email}
                  onChange={handleChange}
                  className={fieldErrors.Email ? "input-error" : ""}
                />
                {fieldErrors.Email && <span className="field-error">{fieldErrors.Email}</span>}
              </div>
              <div className="FildContainer">
                <label htmlFor="Number">شماره تلفن</label>
                <input
                  type="number"
                  name="Number"
                  id="Number"
                  placeholder="09027741653"
                  value={formData.Number}
                  onChange={handleChange}
                  className={fieldErrors.Number ? "input-error" : ""}
                />
                {fieldErrors.Number && <span className="field-error">{fieldErrors.Number}</span>}
              </div>

              {errorMessage && <div className="form-error-msg">{errorMessage}</div>}
              {successMessage && <div className="form-success-msg">{successMessage}</div>}

              <div className="SubmitBtnContainer">
                <button type="submit" className="SubmitProfileBtn">ثبت تغییرات</button>
              </div>
            </form>
            {isAdmin && (
              <button onClick={() => navigate("/AdminPannel")} className="AdmiPannelPro">  <FontAwesomeIcon icon={faUserTie} />پنل ادمین </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default Profile