-- =====================================================================
-- PHASE 2 — reference data for the public site (idempotent; safe in production).
-- All of this is editable later by the Admin; Arabic/Urdu names should get a native-speaker review.
-- =====================================================================

-- ---------- Destinations & cities ------------------------------------------------
update public.destinations set accepts_bookings = true where code in ('PK','IN','BD');
update public.destinations set show_public = false where code = 'BH';          -- origin country, not a destination card
insert into public.destinations (code, name_en, name_ar, name_ur, currency_code, sort_order, accepts_bookings) values
  ('PH','Philippines','الفلبين','فلپائن','PHP',5,false),
  ('ID','Indonesia','إندونيسيا','انڈونیشیا','IDR',6,false),
  ('ET','Ethiopia','إثيوبيا','ایتھوپیا','ETB',7,false)
on conflict (code) do nothing;

insert into public.cities (destination_id, name_en)
select d.id, c.name from (values
  ('PK','Karachi'),('PK','Lahore'),('PK','Islamabad'),('PK','Rawalpindi'),('PK','Faisalabad'),('PK','Multan'),
  ('PK','Peshawar'),('PK','Quetta'),('PK','Sialkot'),('PK','Gujranwala'),('PK','Hyderabad'),
  ('IN','Mumbai'),('IN','Delhi'),('IN','Hyderabad'),('IN','Chennai'),('IN','Kolkata'),('IN','Bengaluru'),
  ('IN','Kochi'),('IN','Kozhikode'),('IN','Thiruvananthapuram'),('IN','Ahmedabad'),('IN','Lucknow'),
  ('BD','Dhaka'),('BD','Chattogram'),('BD','Sylhet'),('BD','Khulna'),('BD','Rajshahi'),
  ('BD','Cumilla'),('BD','Barishal'),('BD','Rangpur'),('BD','Mymensingh')
) c(code, name) join public.destinations d on d.code = c.code
on conflict (destination_id, name_en) do nothing;

-- ---------- Box sizes & shipping modes ------------------------------------------------
insert into public.box_sizes (code, name_en, name_ar, name_ur, sort_order) values
  ('small','Small','صغير','چھوٹا',1), ('medium','Medium','متوسط','درمیانہ',2),
  ('large','Large','كبير','بڑا',3), ('extra_large','Extra Large','كبير جداً','اضافی بڑا',4)
on conflict (code) do nothing;
insert into public.shipping_modes (code, name_en, name_ar, name_ur, sort_order) values
  ('door_to_door','Door-to-Door','من الباب إلى الباب','ڈور ٹو ڈور',1),
  ('office_to_office','Office-to-Office','من مكتب إلى مكتب','آفس ٹو آفس',2),
  ('airport_to_airport','Airport-to-Airport','من مطار إلى مطار','ایئرپورٹ ٹو ایئرپورٹ',3)
on conflict (code) do nothing;

-- ---------- Cargo-contents catalogue ----------------------------------------------------
insert into public.cargo_item_categories (slug, name_en, name_ar, name_ur, sort_order) values
  ('foods','Foods','المواد الغذائية','غذائی اشیاء',1), ('clothes','Clothes','الملابس','کپڑے',2),
  ('kitchen','Kitchen','المطبخ','باورچی خانہ',3), ('electronics','Electronics','الإلكترونيات','الیکٹرانکس',4),
  ('cosmetics','Cosmetics','مستحضرات التجميل','کاسمیٹکس',5), ('other','Other','أخرى','دیگر',6),
  ('furniture','Furniture','الأثاث','فرنیچر',7)
on conflict (slug) do nothing;

insert into public.cargo_items (category_id, name_en, name_ar, name_ur, sort_order)
select c.id, v.en, v.ar, v.ur, v.ord from (values
  ('foods','Milk Powder','حليب بودرة','دودھ پاؤڈر',1), ('foods','Tang Powder','مسحوق تانج','تانگ پاؤڈر',2),
  ('foods','Horlicks','هورليكس','ہارلکس',3), ('foods','Chocolate','شوكولاتة','چاکلیٹ',4),
  ('foods','Dates','تمور','کھجور',5), ('foods','Coffee / Tea','قهوة / شاي','کافی / چائے',6),
  ('foods','Masala','بهارات','مصالحہ',7), ('foods','Olive Oil Small','زيت زيتون (صغير)','زیتون کا تیل (چھوٹا)',8),
  ('foods','Dry Fruits / Kishmish','فواكه مجففة / زبيب','خشک میوہ جات / کشمش',9), ('foods','Kaju / Pista','كاجو / فستق','کاجو / پستہ',10),
  ('clothes','Blanket','بطانية','کمبل',1), ('clothes','Bed Sheet','ملاءة سرير','بیڈ شیٹ',2),
  ('clothes','Borka / Saree','عباءة / ساري','برقعہ / ساڑھی',3), ('clothes','Suit / Cloth / Panjabi','بدلة / قماش / بنجابي','سوٹ / کپڑا / پنجابی',4),
  ('clothes','Parda Cloth','قماش ستائر','پردے کا کپڑا',5), ('clothes','Towel','منشفة','تولیہ',6),
  ('clothes','Clothes / Dress','ملابس / فستان','کپڑے / لباس',7), ('clothes','Ladies Bag','حقيبة نسائية','خواتین کا بیگ',8),
  ('clothes','School Bag','حقيبة مدرسية','اسکول بیگ',9), ('clothes','Dupatta / Chaddar / Hijab','وشاح / شادر / حجاب','دوپٹہ / چادر / حجاب',10),
  ('clothes','Garments Items','ملبوسات','گارمنٹس',11), ('clothes','Mattresses','مراتب','گدے',12),
  ('kitchen','Non-Stick Set','طقم أواني غير لاصقة','نان اسٹک سیٹ',1), ('kitchen','Pressure Cooker','قدر ضغط','پریشر ککر',2),
  ('kitchen','Gas Chula','موقد غاز','گیس چولہا',3), ('kitchen','Kitchen Items','أدوات المطبخ','کچن کا سامان',4),
  ('kitchen','Electric Chula','موقد كهربائي','الیکٹرک چولہا',5),
  ('electronics','Washing Machine','غسالة','واشنگ مشین',1), ('electronics','LED / Normal TV','تلفاز LED / عادي','ایل ای ڈی / عام ٹی وی',2),
  ('electronics','Generator / UPS / AC','مولد كهرباء / UPS / مكيف','جنریٹر / یو پی ایس / اے سی',3), ('electronics','Cooler','كولر','کولر',4),
  ('electronics','Refrigerator / Freezer','ثلاجة / مجمّد','ریفریجریٹر / فریزر',5), ('electronics','Iron','مكواة','استری',6),
  ('electronics','Kettle','غلاية','کیتلی',7), ('electronics','Drill / Grinder','مثقاب / مجلخة','ڈرل / گرائنڈر',8),
  ('electronics','Blender','خلاط','بلینڈر',9), ('electronics','Mixer','ميكسر','مکسر',10),
  ('electronics','Toys / Doll / Bicycle','ألعاب / دمية / دراجة','کھلونے / گڑیا / سائیکل',11),
  ('electronics','Water Dispenser','موزع مياه','واٹر ڈسپنسر',12), ('electronics','Battery','بطارية','بیٹری',13),
  ('cosmetics','Body Lotion','لوشن للجسم','باڈی لوشن',1), ('cosmetics','Soap / Shampoo','صابون / شامبو','صابن / شیمپو',2),
  ('cosmetics','Fair & Lovely','فير آند لافلي','فیئر اینڈ لولی',3), ('cosmetics','Vaseline','فازلين','ویزلین',4),
  ('cosmetics','Move / Vicks','موف / فيكس','موو / وکس',5), ('cosmetics','Perfume / Oil','عطر / زيت','پرفیوم / تیل',6),
  ('cosmetics','Make Up Items','أدوات المكياج','میک اپ کا سامان',7),
  ('other','Bat','مضرب','بیٹ',1), ('other','Shoes','أحذية','جوتے',2), ('other','Parcel','طرد','پارسل',3),
  ('furniture','Door / Door Lock','باب / قفل باب','دروازہ / تالا',1), ('furniture','Home Furniture','أثاث منزلي','گھریلو فرنیچر',2),
  ('furniture','Fan & Iron Stand','مروحة وحامل مكواة','پنکھا اور آئرن اسٹینڈ',3), ('furniture','Sofa / Bed Set','طقم كنب / سرير','صوفہ / بیڈ سیٹ',4),
  ('furniture','Dressing Table','تسريحة','ڈریسنگ ٹیبل',5)
) v(cat, en, ar, ur, ord) join public.cargo_item_categories c on c.slug = v.cat
on conflict (category_id, name_en) do nothing;

-- ---------- Services (replaces the Phase 1 placeholders) ------------------------------------
update public.services set code = 'air_freight'          where code = 'air_cargo' and not exists (select 1 from public.services where code = 'air_freight');
update public.services set code = 'sea_freight'          where code = 'sea_cargo' and not exists (select 1 from public.services where code = 'sea_freight');
update public.services set code = 'packing_bubble_wrap'  where code = 'packing'   and not exists (select 1 from public.services where code = 'packing_bubble_wrap');

insert into public.services (code, name_en, name_ar, name_ur, description_en, description_ar, description_ur, kind, show_in_cart, sort_order) values
 ('international_shipment','International Shipment','الشحن الدولي','بین الاقوامی شپمنٹ',
  'Cargo shipped from Bahrain to our destination countries.','شحن البضائع من البحرين إلى الدول التي نخدمها.','بحرین سے ہماری خدمات والے ممالک تک کارگو کی ترسیل۔','service',false,1),
 ('air_freight','Air Freight','الشحن الجوي','ایئر فریٹ',
  'Fast air cargo for time-sensitive shipments.','شحن جوي سريع للشحنات العاجلة.','فوری شپمنٹس کے لیے تیز فضائی کارگو۔','service',false,2),
 ('sea_freight','Sea Freight','الشحن البحري','سی فریٹ',
  'Economical sea cargo for larger and heavier consignments.','شحن بحري اقتصادي للشحنات الكبيرة والثقيلة.','بڑی اور بھاری کھیپوں کے لیے کفایتی سمندری کارگو۔','service',false,3),
 ('road_delivery','Road Delivery','التوصيل البري','روڈ ڈیلیوری',
  'Road transport and final-mile delivery.','النقل البري والتوصيل حتى الوجهة النهائية.','سڑک کے ذریعے ترسیل اور آخری مقام تک ڈیلیوری۔','service',false,4),
 ('gcc_road_delivery','GCC Road Delivery','التوصيل البري داخل دول الخليج','خلیجی ممالک میں روڈ ڈیلیوری',
  'Road delivery services across the GCC.','خدمات التوصيل البري داخل دول مجلس التعاون الخليجي.','خلیجی تعاون کونسل کے ممالک میں روڈ ڈیلیوری سروس۔','service',false,5),
 ('door_to_door','Door-to-Door','من الباب إلى الباب','ڈور ٹو ڈور',
  'We collect from your door and deliver to the receiver’s door.','نستلم من باب منزلك ونوصل إلى باب المستلم.','ہم آپ کے دروازے سے وصول کر کے وصول کنندہ کے دروازے تک پہنچاتے ہیں۔','service',false,6),
 ('airport_to_airport','Airport-to-Airport','من مطار إلى مطار','ایئرپورٹ ٹو ایئرپورٹ',
  'Cargo moved between airports for collection by the receiver.','نقل الشحنة بين المطارات ليستلمها المستلم.','کارگو ایئرپورٹس کے درمیان منتقل ہوتا ہے تاکہ وصول کنندہ خود وصول کرے۔','service',false,7),
 ('packing_bubble_wrap','Packing & Bubble Wrap','التغليف وبلاستيك الفقاعات','پیکنگ اور ببل ریپ',
  'Protective packing with bubble wrap for fragile items.','تغليف واقٍ ببلاستيك الفقاعات للأغراض القابلة للكسر.','نازک اشیاء کے لیے ببل ریپ کے ساتھ حفاظتی پیکنگ۔','packing',true,8),
 ('wooden_box_packing','Wooden Box Packing','التغليف بصناديق خشبية','لکڑی کے ڈبے میں پیکنگ',
  'Strong wooden crates for heavy or valuable goods.','صناديق خشبية متينة للبضائع الثقيلة أو الثمينة.','بھاری یا قیمتی سامان کے لیے مضبوط لکڑی کے کریٹس۔','packing',true,9),
 ('box_sizes_service','Different Box Sizes','أحجام صناديق مختلفة','مختلف سائز کے ڈبے',
  'Small, medium, large and extra-large boxes to suit your cargo.','صناديق صغيرة ومتوسطة وكبيرة وكبيرة جداً تناسب شحنتك.','آپ کے سامان کے مطابق چھوٹے، درمیانے، بڑے اور اضافی بڑے ڈبے۔','service',false,10),
 ('strapping','Strapping','الربط بالأشرطة','اسٹریپنگ',
  'Strapping to keep boxes secure during transport.','ربط الصناديق بأشرطة لتأمينها أثناء النقل.','نقل و حمل کے دوران ڈبوں کو محفوظ رکھنے کے لیے اسٹریپنگ۔','packing',true,11),
 ('delivery_pickup','Delivery & Pick Up','التوصيل والاستلام','ڈیلیوری اور پک اپ',
  'Pick-up from the sender and delivery to the receiver.','الاستلام من المرسل والتوصيل إلى المستلم.','بھیجنے والے سے وصولی اور وصول کنندہ تک ڈیلیوری۔','service',false,12)
on conflict (code) do update set
  name_en = excluded.name_en, name_ar = excluded.name_ar, name_ur = excluded.name_ur,
  description_en = excluded.description_en, description_ar = excluded.description_ar, description_ur = excluded.description_ur,
  kind = excluded.kind, show_in_cart = excluded.show_in_cart, sort_order = excluded.sort_order, is_active = true;

insert into public.company_settings (key, value, is_public) values
  ('shop_sales_enabled', 'false', false)      -- set to true only when you are ready to take product orders with prices
on conflict (key) do nothing;
