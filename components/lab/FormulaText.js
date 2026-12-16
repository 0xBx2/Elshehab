/**
 * نص فيه صيغ كيميائية: كل صيغة بتتعرض في جزيرة LTR معزولة بأرقام صغيرة،
 * عشان العربي حوالينها ميعكسش ترتيب رموزها.
 */

const FORMULA_CORE = /^[A-Za-z0-9()[\]·.^+-]+$/;

function Formula({ text }) {
  const parts = [];
  let index = 0;
  let key = 0;
  while (index < text.length) {
    // الشحنة الأيونية: ^2- أو ^+ بتبقى رقم صغير فوق
    const charge = text.slice(index).match(/^\^(\d*)([+-])/);
    if (charge) {
      parts.push(<sup key={key++}>{charge[1]}{charge[2]}</sup>);
      index += charge[0].length;
      continue;
    }

    const match = text.slice(index).match(/^([A-Z][a-z]?|\)|\])(\d+)/);
    if (match) {
      parts.push(
        <span key={key++}>
          {match[1]}
          <sub>{match[2]}</sub>
        </span>,
      );
      index += match[0].length;
      continue;
    }
    parts.push(<span key={key++}>{text[index]}</span>);
    index += 1;
  }
  return (
    <span className="ft-formula" dir="ltr">
      {parts}
    </span>
  );
}

export default function FormulaText({ text }) {
  const source = String(text || '');
  if (!source) return null;

  return (
    <>
      {source.split(/(\s+)/).map((token, tokenIndex) => {
        if (!token.trim()) return <span key={`s-${tokenIndex}`}>{token}</span>;

        // بنفصل علامات الترقيم الملزوقة في آخر الكلمة أو أولها
        const lead = (token.match(/^[،:.؛()«»"'!?]+/) || [''])[0];
        const trail = (token.match(/[،:.؛«»"'!?]+$/) || [''])[0];
        const core = token.slice(lead.length, token.length - trail.length);

        if (core.length > 1 && /[A-Za-z]/.test(core) && FORMULA_CORE.test(core)) {
          return (
            <span key={`f-${tokenIndex}`}>
              {lead}
              <Formula text={core} />
              {trail}
            </span>
          );
        }

        return <span key={`t-${tokenIndex}`}>{token}</span>;
      })}
    </>
  );
}
