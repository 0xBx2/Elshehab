/**
 * بنك الأسئلة: أسئلة جاهزة يختار منها الأستاذ ويضيفها لأي امتحان.
 * كل سؤال ٤ اختيارات وإجابة صحيحة واحدة وشرح قصير.
 */

export const QUESTION_TOPICS = {
  symbols: 'رموز وصيغ',
  mole: 'المول والحسابات',
  reactions: 'أنواع التفاعلات',
  solutions: 'محاليل وتركيز',
  gases: 'غازات',
  periodic: 'الجدول الدوري',
  bonding: 'الروابط',
  organic: 'كيمياء عضوية',
};

export const DIFFICULTIES = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
};

export const QUESTION_BANK = [
  { id: 'q1', topic: 'symbols', grade: '1', difficulty: 'easy', points: 1, text: 'رمز عنصر البوتاسيوم هو:', options: ['K', 'P', 'Po', 'Ka'], correctIndex: 0, explanation: 'K من كاليم (Kalium) الاسم اللاتيني للبوتاسيوم.' },
  { id: 'q2', topic: 'symbols', grade: '1', difficulty: 'medium', points: 1, text: 'صيغة كبريتات النحاس الثنائي المتهدرتة:', options: ['CuSO4', 'CuSO4.5H2O', 'Cu2SO4', 'Cu(OH)2'], correctIndex: 1, explanation: 'خمس جزيئات ماء تبلور مع كل وحدة.' },
  { id: 'q3', topic: 'symbols', grade: '1', difficulty: 'medium', points: 1, text: 'عدد ذرات الأكسجين في Ca3(PO4)2:', options: ['4', '6', '8', '12'], correctIndex: 2, explanation: 'مجموعتان فوسفات، كل واحدة فيها ٤ ذرات أكسجين = ٨.' },
  { id: 'q4', topic: 'symbols', grade: '2', difficulty: 'easy', points: 1, text: 'شحنة أيون الكبريتات:', options: ['-1', '-2', '+2', '-3'], correctIndex: 1, explanation: 'SO4^2- سالب اثنين.' },
  { id: 'q5', topic: 'mole', grade: '1', difficulty: 'hard', points: 1, text: 'عدد مولات 36 جم من الماء (M = 18):', options: ['0.5', '1', '2', '18'], correctIndex: 2, explanation: 'n = 36 ÷ 18 = 2 مول.' },
  { id: 'q6', topic: 'mole', grade: '2', difficulty: 'hard', points: 1, text: 'عدد الجزيئات في 0.5 مول:', options: ['3.01 × 10²³', '6.02 × 10²³', '1.2 × 10²⁴', '0.5 × 10²³'], correctIndex: 0, explanation: '0.5 × 6.02 × 10²³ = 3.01 × 10²³.' },
  { id: 'q7', topic: 'mole', grade: '2', difficulty: 'medium', points: 1, text: 'كتلة مول واحد من NaOH (Na=23, O=16, H=1):', options: ['40 جم', '44 جم', '56 جم', '23 جم'], correctIndex: 0, explanation: '23 + 16 + 1 = 40.' },
  { id: 'q8', topic: 'mole', grade: '3', difficulty: 'hard', points: 1, text: 'حجم 0.25 مول من غاز في الظروف القياسية:', options: ['2.24 لتر', '5.6 لتر', '11.2 لتر', '22.4 لتر'], correctIndex: 1, explanation: '0.25 × 22.4 = 5.6 لتر.' },
  { id: 'q9', topic: 'mole', grade: '3', difficulty: 'hard', points: 1, text: 'النسبة المئوية للأكسجين في الماء (M = 18):', options: ['11.1٪', '50٪', '88.9٪', '16٪'], correctIndex: 2, explanation: '(16 ÷ 18) × 100 = 88.9٪.' },
  { id: 'q10', topic: 'reactions', grade: '1', difficulty: 'easy', points: 1, text: 'تفاعل كربونات الكالسيوم بالتسخين نوعه:', options: ['اتحاد', 'تحلل حراري', 'استبدال', 'تعادل'], correctIndex: 1, explanation: 'مركب واحد بيتحلل لمركبين.' },
  { id: 'q11', topic: 'reactions', grade: '1', difficulty: 'easy', points: 1, text: 'ناتج احتراق الماغنسيوم في الأكسجين:', options: ['MgO', 'Mg(OH)2', 'MgCl2', 'MgCO3'], correctIndex: 0, explanation: 'احتراق المعدن بيدّي أكسيد.' },
  { id: 'q12', topic: 'reactions', grade: '2', difficulty: 'medium', points: 1, text: 'عند وضع حديد في محلول كبريتات النحاس:', options: ['مفيش تفاعل', 'النحاس بيترسب واللون الأزرق بيبهت', 'الحديد بيترسب', 'غاز بيتصاعد'], correctIndex: 1, explanation: 'الحديد أنشط من النحاس، فبيحل محله.' },
  { id: 'q13', topic: 'reactions', grade: '2', difficulty: 'easy', points: 1, text: 'راسب هيدروكسيد الحديد الثالث لونه:', options: ['أزرق', 'أبيض', 'أخضر', 'بني محمر'], correctIndex: 3, explanation: 'Fe(OH)3 بني محمر.' },
  { id: 'q14', topic: 'reactions', grade: '1', difficulty: 'medium', points: 1, text: 'إضافة حمض الهيدروكلوريك لكربونات الصوديوم بتطلع:', options: ['هيدروجين', 'أكسجين', 'ثاني أكسيد الكربون', 'كلور'], correctIndex: 2, explanation: 'الكربونات مع الحمض بتطلع CO2.' },
  { id: 'q15', topic: 'reactions', grade: '3', difficulty: 'easy', points: 1, text: 'العامل المساعد في تحلل كلورات البوتاسيوم:', options: ['ثاني أكسيد المنجنيز', 'الحديد', 'البلاتين', 'النيكل'], correctIndex: 0, explanation: 'MnO2 بيسرّع التحلل.' },
  { id: 'q16', topic: 'solutions', grade: '2', difficulty: 'medium', points: 1, text: 'تركيز محلول فيه 0.5 مول في 2 لتر:', options: ['0.25 مول/لتر', '0.5 مول/لتر', '1 مول/لتر', '2 مول/لتر'], correctIndex: 0, explanation: 'C = n ÷ V = 0.5 ÷ 2 = 0.25.' },
  { id: 'q17', topic: 'solutions', grade: '3', difficulty: 'hard', points: 1, text: 'تخفيف 100 مل من محلول 2 مول/لتر لـ 400 مل بيدي تركيز:', options: ['0.5 مول/لتر', '1 مول/لتر', '2 مول/لتر', '4 مول/لتر'], correctIndex: 0, explanation: 'C1V1 = C2V2 يبقى C2 = 0.5.' },
  { id: 'q18', topic: 'solutions', grade: '2', difficulty: 'easy', points: 1, text: 'المحلول اللي بيوصّل الكهرباء:', options: ['سكر في ماء', 'ملح في ماء', 'زيت في ماء', 'كحول في ماء'], correctIndex: 1, explanation: 'الملح بيتأين وبيوصّل.' },
  { id: 'q19', topic: 'solutions', grade: '3', difficulty: 'hard', points: 1, text: 'الأس الهيدروجيني لمحلول [H+] = 0.001:', options: ['1', '3', '7', '11'], correctIndex: 1, explanation: 'pH = -log(0.001) = 3.' },
  { id: 'q20', topic: 'solutions', grade: '1', difficulty: 'easy', points: 1, text: 'كل النترات في الماء:', options: ['قابلة للذوبان', 'غير قابلة للذوبان', 'بتترسب دايمًا', 'بتتحلل'], correctIndex: 0, explanation: 'قاعدة عامة بدون استثناء.' },
  { id: 'q21', topic: 'gases', grade: '1', difficulty: 'easy', points: 1, text: 'الغاز اللي بيعكّر ماء الجير:', options: ['O2', 'H2', 'CO2', 'N2'], correctIndex: 2, explanation: 'CO2 بيكوّن كربونات كالسيوم غير ذائبة.' },
  { id: 'q22', topic: 'gases', grade: '2', difficulty: 'medium', points: 1, text: 'قانون بويل بيربط بين:', options: ['الضغط والحجم', 'الحجم والحرارة', 'الضغط والحرارة', 'المولات والحجم'], correctIndex: 0, explanation: 'عند ثبات الحرارة.' },
  { id: 'q23', topic: 'gases', grade: '3', difficulty: 'medium', points: 1, text: 'لو الضغط اتضاعف والحرارة ثابتة فالحجم:', options: ['بيتضاعف', 'بيقل للنص', 'ثابت', 'بيقل للربع'], correctIndex: 1, explanation: 'علاقة عكسية بين الضغط والحجم.' },
  { id: 'q24', topic: 'gases', grade: '2', difficulty: 'easy', points: 1, text: 'الغاز اللي بيدي فرقعة مع شظية مشتعلة:', options: ['الهيدروجين', 'الأكسجين', 'النيتروجين', 'ثاني أكسيد الكربون'], correctIndex: 0, explanation: 'الهيدروجين بيشتعل بفرقعة.' },
  { id: 'q25', topic: 'periodic', grade: '1', difficulty: 'easy', points: 1, text: 'عدد العناصر في الدورة الثانية:', options: ['2', '8', '18', '32'], correctIndex: 1, explanation: 'الدورة الثانية فيها ٨ عناصر.' },
  { id: 'q26', topic: 'periodic', grade: '2', difficulty: 'medium', points: 1, text: 'العناصر في نفس المجموعة بتتشابه في:', options: ['عدد النيوترونات', 'عدد إلكترونات التكافؤ', 'الكتلة الذرية', 'عدد المستويات'], correctIndex: 1, explanation: 'ده اللي بيديها خواص متشابهة.' },
  { id: 'q27', topic: 'periodic', grade: '1', difficulty: 'easy', points: 1, text: 'أقوى الفلزات القلوية نشاطًا:', options: ['الليثيوم', 'الصوديوم', 'البوتاسيوم', 'الفرانسيوم'], correctIndex: 3, explanation: 'النشاط بيزيد لأسفل المجموعة.' },
  { id: 'q28', topic: 'periodic', grade: '3', difficulty: 'medium', points: 1, text: 'عدد إلكترونات التكافؤ في ذرة الكلور:', options: ['1', '5', '7', '8'], correctIndex: 2, explanation: 'الكلور في المجموعة السابعة = ٧ إلكترونات تكافؤ.' },
  { id: 'q29', topic: 'bonding', grade: '1', difficulty: 'easy', points: 1, text: 'الرابطة في جزيء الماء:', options: ['أيونية', 'تساهمية قطبية', 'تساهمية نقية', 'فلزية'], correctIndex: 1, explanation: 'فرق الكهروسالبية بين H وO بيدي قطبية.' },
  { id: 'q30', topic: 'bonding', grade: '2', difficulty: 'easy', points: 1, text: 'الرابطة في كلوريد الصوديوم:', options: ['أيونية', 'تساهمية', 'فلزية', 'هيدروجينية'], correctIndex: 0, explanation: 'فلز + لافلز بفرق كبير في الكهروسالبية.' },
  { id: 'q31', topic: 'bonding', grade: '2', difficulty: 'medium', points: 1, text: 'الفلزات بتوصّل الكهرباء بسبب:', options: ['أيوناتها', 'الإلكترونات الحرة', 'الروابط التساهمية', 'النيوترونات'], correctIndex: 1, explanation: 'بحر الإلكترونات الحرة.' },
  { id: 'q32', topic: 'organic', grade: '3', difficulty: 'easy', points: 1, text: 'الصيغة العامة للألكانات:', options: ['CnH2n', 'CnH2n+2', 'CnH2n-2', 'CnHn'], correctIndex: 1, explanation: 'ألكانات مشبعة.' },
  { id: 'q33', topic: 'organic', grade: '3', difficulty: 'medium', points: 1, text: 'الإيثيلين بيزيح ماء البروم:', options: ['لونه بيثبت', 'لونه بيختفي', 'بيبقى أزرق', 'بيترسب'], correctIndex: 1, explanation: 'الرابطة المزدوجة بتتفاعل مع البروم فبيختفي لونه.' },
  { id: 'q34', topic: 'organic', grade: '3', difficulty: 'medium', points: 1, text: 'ناتج أكسدة الإيثانول الأولية:', options: ['إيثانال', 'إيثانويك أسيد', 'إيثيلين', 'ميثان'], correctIndex: 0, explanation: 'أكسدة أولية بتدي ألدهيد.' },
  { id: 'q35', topic: 'organic', grade: '3', difficulty: 'easy', points: 1, text: 'عدد ذرات الكربون في البروبان:', options: ['2', '3', '4', '5'], correctIndex: 1, explanation: 'برو = ٣ كربون.' },
  { id: 'q36', topic: 'organic', grade: '3', difficulty: 'easy', points: 1, text: 'الألكاينات فيها:', options: ['رابطة ثلاثية', 'رابطة مزدوجة', 'روابط أحادية فقط', 'حلقة عطرية'], correctIndex: 0, explanation: 'زي الإيثاين C2H2.' },
];

export default QUESTION_BANK;
