/**
 * كروت المراجعة: سؤال قصير في وش الكارت وإجابة في ضهره.
 * كلها معلومات منهج، ومكتوبة بالعربي زي ما الطالب بيذاكرها.
 */

export const CARD_TOPICS = {
  symbols: 'رموز وأسماء',
  valency: 'التكافؤ',
  gases: 'اختبارات الغازات',
  colours: 'الألوان والرواسب',
  laws: 'قوانين وحسابات',
  rules: 'قواعد تحفظ',
};

export const FLASHCARDS = [
  // رموز وأسماء
  { id: 'sym-na', topic: 'symbols', front: 'رمز الصوديوم؟', back: 'Na' },
  { id: 'sym-k', topic: 'symbols', front: 'رمز البوتاسيوم؟', back: 'K' },
  { id: 'sym-ca', topic: 'symbols', front: 'رمز الكالسيوم؟', back: 'Ca' },
  { id: 'sym-fe', topic: 'symbols', front: 'رمز الحديد؟', back: 'Fe' },
  { id: 'sym-cu', topic: 'symbols', front: 'رمز النحاس؟', back: 'Cu' },
  { id: 'sym-zn', topic: 'symbols', front: 'رمز الزنك؟', back: 'Zn' },
  { id: 'sym-ag', topic: 'symbols', front: 'رمز الفضة؟', back: 'Ag' },
  { id: 'sym-pb', topic: 'symbols', front: 'رمز الرصاص؟', back: 'Pb' },
  { id: 'sym-s', topic: 'symbols', front: 'رمز الكبريت؟', back: 'S' },
  { id: 'sym-cl', topic: 'symbols', front: 'رمز الكلور؟', back: 'Cl' },
  { id: 'sym-mn', topic: 'symbols', front: 'رمز المنجنيز؟', back: 'Mn' },
  { id: 'sym-cr', topic: 'symbols', front: 'رمز الكروم؟', back: 'Cr' },
  { id: 'sym-hg', topic: 'symbols', front: 'رمز الزئبق؟', back: 'Hg' },
  { id: 'sym-au', topic: 'symbols', front: 'رمز الذهب؟', back: 'Au' },

  // التكافؤ
  { id: 'val-na', topic: 'valency', front: 'تكافؤ الصوديوم؟', back: '+1' },
  { id: 'val-ca', topic: 'valency', front: 'تكافؤ الكالسيوم؟', back: '+2' },
  { id: 'val-al', topic: 'valency', front: 'تكافؤ الألومنيوم؟', back: '+3' },
  { id: 'val-cl', topic: 'valency', front: 'تكافؤ الكلور في الكلوريدات؟', back: '-1' },
  { id: 'val-o', topic: 'valency', front: 'تكافؤ الأكسجين؟', back: '-2' },
  { id: 'val-so4', topic: 'valency', front: 'شحنة مجموعة الكبريتات؟', back: 'SO4^2- (سالب ٢)' },
  { id: 'val-no3', topic: 'valency', front: 'شحنة مجموعة النترات؟', back: 'NO3^- (سالب ١)' },
  { id: 'val-co3', topic: 'valency', front: 'شحنة مجموعة الكربونات؟', back: 'CO3^2- (سالب ٢)' },
  { id: 'val-po4', topic: 'valency', front: 'شحنة مجموعة الفوسفات؟', back: 'PO4^3- (سالب ٣)' },
  { id: 'val-nh4', topic: 'valency', front: 'شحنة مجموعة الأمونيوم؟', back: 'NH4^+ (موجب ١)' },
  { id: 'val-oh', topic: 'valency', front: 'شحنة مجموعة الهيدروكسيد؟', back: 'OH^- (سالب ١)' },

  // اختبارات الغازات
  { id: 'gas-co2', topic: 'gases', front: 'إزاي تختبر ثاني أكسيد الكربون؟', back: 'بيعكّر ماء الجير (هيدروكسيد الكالسيوم).' },
  { id: 'gas-o2', topic: 'gases', front: 'إزاي تختبر الأكسجين؟', back: 'بيعيد إشعال شظية خشب متوهجة.' },
  { id: 'gas-h2', topic: 'gases', front: 'إزاي تختبر الهيدروجين؟', back: 'بيشتعل بفرقعة مع شظية مشتعلة.' },
  { id: 'gas-nh3', topic: 'gases', front: 'إزاي تختبر الأمونيا؟', back: 'بتحمّر ورقة عباد الشمس الحمراء المبللة.' },
  { id: 'gas-cl2', topic: 'gases', front: 'إزاي تختبر الكلور؟', back: 'بيبيّض عباد الشمس المبلل وريحته نفاذة.' },
  { id: 'gas-so2', topic: 'gases', front: 'إزاي تختبر ثاني أكسيد الكبريت؟', back: 'بيحمّر عباد الشمس المبلل وبيبيّض بعض الأصباغ.' },
  { id: 'gas-hcl', topic: 'gases', front: 'إزاي تختبر كلوريد الهيدروجين؟', back: 'بيحمّر عباد الشمس المبلل، وبيطلع دخان أبيض مع الأمونيا.' },

  // الألوان والرواسب
  { id: 'col-cuoh2', topic: 'colours', front: 'لون هيدروكسيد النحاس؟', back: 'أزرق.' },
  { id: 'col-feoh3', topic: 'colours', front: 'لون هيدروكسيد الحديد الثالث؟', back: 'بني محمر.' },
  { id: 'col-feoh2', topic: 'colours', front: 'لون هيدروكسيد الحديد الثاني؟', back: 'أخضر فاتح، وبيغمق في الهوا.' },
  { id: 'col-agcl', topic: 'colours', front: 'لون كلوريد الفضة؟', back: 'أبيض، وبيغمق في الضوء.' },
  { id: 'col-pbi2', topic: 'colours', front: 'لون يوديد الرصاص؟', back: 'أصفر ذهبي.' },
  { id: 'col-baso4', topic: 'colours', front: 'لون كبريتات الباريوم؟', back: 'أبيض.' },
  { id: 'col-cuso4', topic: 'colours', front: 'لون كبريتات النحاس المتهدرتة؟', back: 'أزرق، وبيبقى أبيض بعد التسخين.' },
  { id: 'col-mno4', topic: 'colours', front: 'لون أيون البرمنجنات؟', back: 'بنفسجي.' },
  { id: 'col-cr2o7', topic: 'colours', front: 'لون أيون ثاني الكرومات؟', back: 'برتقالي، وبيبقى أخضر لما بيتختزل.' },

  // قوانين وحسابات
  { id: 'law-avogadro', topic: 'laws', front: 'عدد أفوجادرو؟', back: '6.02 × 10²³ جزيء في المول.' },
  { id: 'law-mole', topic: 'laws', front: 'علاقة المول بالكتلة؟', back: 'عدد المولات = الكتلة ÷ الكتلة المولية.' },
  { id: 'law-molar-volume', topic: 'laws', front: 'حجم مول الغاز في الظروف القياسية؟', back: '22.4 لتر عند 0°س وضغط جوي واحد.' },
  { id: 'law-concentration', topic: 'laws', front: 'قانون التركيز المولاري؟', back: 'التركيز = عدد المولات ÷ الحجم باللتر.' },
  { id: 'law-conservation', topic: 'laws', front: 'قانون حفظ المادة؟', back: 'كتلة المتفاعلات = كتلة النواتج، وعدد الذرات ثابت.' },
  { id: 'law-dilution', topic: 'laws', front: 'قانون التخفيف؟', back: 'C1 × V1 = C2 × V2.' },
  { id: 'law-ph', topic: 'laws', front: 'الأس الهيدروجيني للماء المتعادل؟', back: 'pH = 7 عند 25°س.' },

  // قواعد تحفظ
  { id: 'rule-solubility', topic: 'rules', front: 'كل النترات في الماء؟', back: 'قابلة للذوبان، مفيش استثناء.' },
  { id: 'rule-chlorides', topic: 'rules', front: 'كلوريدات اللي مش بتذوب؟', back: 'كلوريد الفضة والرصاص، وباقي الكلوريدات بتذوب.' },
  { id: 'rule-carbonates', topic: 'rules', front: 'الكربونات في الماء؟', back: 'مش بتذوب إلا كربونات الصوديوم والبوتاسيوم والأمونيوم.' },
  { id: 'rule-activity', topic: 'rules', front: 'متى يحل معدن محل معدن تاني؟', back: 'لو هو أنشط منه في متسلسلة النشاط، والملح في محلول.' },
  { id: 'rule-acid-metal', topic: 'rules', front: 'المعادن اللي بتتفاعل مع الأحماض المخففة؟', back: 'اللي فوق الهيدروجين في متسلسلة النشاط.' },
  { id: 'rule-oxidation', topic: 'rules', front: 'الأكسدة إيه؟', back: 'فقد إلكترونات وزيادة في عدد التأكسد.' },
  { id: 'rule-reduction', topic: 'rules', front: 'الاختزال إيه؟', back: 'كسب إلكترونات ونقص في عدد التأكسد.' },
  { id: 'rule-catalyst', topic: 'rules', front: 'العامل المساعد بيعمل إيه؟', back: 'بيسرّع التفاعل من غير ما يتغير هو نفسه في الآخر.' },
];

export default FLASHCARDS;
