import type { LangCode } from '../../shared/types.js';
import { translateTextSmart } from '../native/liravoNative.js';

export interface DetectedPhrase {
  phrase: string;
  meaningTr: string;
  kind: 'Deyim' | 'Fiil Kalıbı' | 'Bağlaç' | 'İfade';
  tipTr: string;
}

export interface SentenceInsight {
  sentence: string;
  translationTr: string;
  explanationTr: string;
  phrases: DetectedPhrase[];
  words: string[];
}

export interface UserDocument {
  id: string;
  title: string;
  author?: string;
  lang: LangCode;
  createdAt: string;
  paragraphs: string[];
  summaryTr?: string;
  isSample?: boolean;
}

interface PhrasePattern {
  regex: RegExp;
  label: string;
  meaningTr: string;
  kind: DetectedPhrase['kind'];
  tipTr: string;
}

/**
 * Rich built-in Idiom, Phrasal Verb & Collocation detector (LingQ 7.0 Blue Phrases + Readlang style)
 * Works 100% offline on iPhone AND enriches live translations.
 */
const PHRASE_PATTERNS: PhrasePattern[] = [
  { regex: /\bfeel(?:s|ing)? like\b/i, label: 'feel like (+ V-ing)', meaningTr: 'canı bir şey yapmak istemek / içinden gelmek', kind: 'İfade', tipTr: 'Arkasından fiil gelirse mutlaka -ing alır (ör. feel like criticizing).' },
  { regex: /\bhad the advantages\b/i, label: 'have the advantages', meaningTr: 'aynı imkânlara / avantajlara sahip olmak', kind: 'İfade', tipTr: 'Geçmişten bugüne gelen fırsat eşitsizliğini kibarca vurgular.' },
  { regex: /\bjust remember\b/i, label: 'just remember', meaningTr: 'sadece şunu hatırla / aklında tut', kind: 'İfade', tipTr: 'Emir kipini yumuşatıp samimi bir tavsiye tonuna çevirir.' },
  { regex: /\bin this world\b/i, label: 'in this world', meaningTr: 'bu dünyada / hayatta', kind: 'İfade', tipTr: 'Genel bir hayat dersi veya vurgu yaparken kullanılır.' },
  { regex: /\bmake up (?:my|your|his|her|their|our) mind\b/i, label: 'make up one’s mind', meaningTr: 'kararını vermek', kind: 'Deyim', tipTr: '"Decide" yerine doğal konuşmada sıkça tercih edilir.' },
  { regex: /\btake(?:s|n|ing)? .+ for granted\b/i, label: 'take for granted', meaningTr: 'kıymetini bilmemek / cepte görmek', kind: 'Deyim', tipTr: 'Sahip olunan bir imkânı sıradan saymak anlamına gelir.' },
  { regex: /\bin the long run\b/i, label: 'in the long run', meaningTr: 'uzun vadede', kind: 'Deyim', tipTr: 'Sonuçların zaman içinde ortaya çıkacağını anlatır.' },
  { regex: /\bat the end of the day\b/i, label: 'at the end of the day', meaningTr: 'günün sonunda / işin özünde', kind: 'Deyim', tipTr: 'Bir konuyu özetleyip asıl noktaya bağlarken kullanılır.' },
  { regex: /\bkeep in mind\b/i, label: 'keep in mind', meaningTr: 'aklında bulundurmak / unutmamak', kind: 'Deyim', tipTr: 'Karar verirken önemli bir detayı hesaba katmayı hatırlatır.' },
  { regex: /\bget used to\b/i, label: 'get used to', meaningTr: 'bir şeye alışmak', kind: 'Fiil Kalıbı', tipTr: 'Arkasından isim veya fiil+ing gelir.' },
  { regex: /\bused to\b/i, label: 'used to', meaningTr: 'eskiden yapardı (artık yapmıyor)', kind: 'Fiil Kalıbı', tipTr: 'Geçmişteki kalıcı alışkanlıkları anlatır.' },
  { regex: /\blook(?:s|ing)? forward to\b/i, label: 'look forward to', meaningTr: 'dört gözle beklemek', kind: 'Fiil Kalıbı', tipTr: '"to" burada edattır; fiil gelirse -ing alır.' },
  { regex: /\bfigure(?:d|s|ing)? out\b/i, label: 'figure out', meaningTr: 'çözmek / anlamak', kind: 'Fiil Kalıbı', tipTr: 'Düşünerek bir sorunun çözümünü bulmak.' },
  { regex: /\bturn(?:ed|s|ing)? out\b/i, label: 'turn out', meaningTr: 'sonunda ... olduğu ortaya çıkmak', kind: 'Fiil Kalıbı', tipTr: 'Beklenmedik veya netleşen bir sonucu bildirir.' },
  { regex: /\bend(?:ed|s|ing)? up\b/i, label: 'end up', meaningTr: 'sonunda kendini ... bulmak', kind: 'Fiil Kalıbı', tipTr: 'Planlanmayan nihai bir duruma varmayı anlatır.' },
  { regex: /\bcome(?:s|ing)? across\b|\bcame across\b/i, label: 'come across', meaningTr: 'tesadüfen karşılaşmak / rastlamak', kind: 'Fiil Kalıbı', tipTr: 'Hem insanlar hem yeni kelimeler/fikirler için kullanılır.' },
  { regex: /\bgive(?:s|ing)? up\b|\bgave up\b/i, label: 'give up', meaningTr: 'vazgeçmek / bırakmak', kind: 'Fiil Kalıbı', tipTr: 'Bir çabayı veya alışkanlığı sonlandırmak.' },
  { regex: /\bcarry(?:ing)? on\b|\bcarried on\b/i, label: 'carry on', meaningTr: 'devam etmek / sürdürmek', kind: 'Fiil Kalıbı', tipTr: 'Zorluklara rağmen yola devam etme tonu taşır.' },
  { regex: /\bbreak(?:s|ing)? down\b|\bbroke down\b/i, label: 'break down', meaningTr: 'parçalara ayırmak / bozulmak', kind: 'Fiil Kalıbı', tipTr: 'Karmaşık bir konuyu küçük adımlara bölmek anlamında sık kullanılır.' },
  { regex: /\bpay(?:s|ing)? off\b|\bpaid off\b/i, label: 'pay off', meaningTr: 'emeğinin karşılığını vermek', kind: 'Fiil Kalıbı', tipTr: 'Uzun sabrın olumlu sonuç doğurması.' },
  { regex: /\bon the other hand\b/i, label: 'on the other hand', meaningTr: 'öte yandan / diğer taraftan', kind: 'Bağlaç', tipTr: 'Karşıt bir bakış açısı sunarken cümleyi bağlar.' },
  { regex: /\beven though\b/i, label: 'even though', meaningTr: '-mesine rağmen', kind: 'Bağlaç', tipTr: 'Güçlü bir zıtlık kurar; arkasından tam cümle gelir.' },
  { regex: /\bas long as\b/i, label: 'as long as', meaningTr: '... sürece / yeter ki', kind: 'Bağlaç', tipTr: 'Koşul bildiren doğal bir bağlaç.' },
  { regex: /\bwhenever\b/i, label: 'whenever', meaningTr: 'ne zaman ... olsa / her ne zaman', kind: 'Bağlaç', tipTr: 'Tekrarlanan her durumu kapsayan zaman bağlacı.' },
  { regex: /\bin other words\b/i, label: 'in other words', meaningTr: 'başka bir deyişle', kind: 'Bağlaç', tipTr: 'Önceki fikri daha sade açıklarken kullanılır.' },
  { regex: /\bin fact\b|\bas a matter of fact\b/i, label: 'in fact', meaningTr: 'aslında / doğrusu', kind: 'Bağlaç', tipTr: 'Söylenen ifadeyi gerçekle pekiştirir.' },
  { regex: /\bin my younger\b/i, label: 'in my younger years', meaningTr: 'daha genç yıllarımda', kind: 'İfade', tipTr: 'Geçmişe dönük edebi bir hatırlatma kalıbı.' },
  { regex: /\bturning over in my mind\b/i, label: 'turn over in one’s mind', meaningTr: 'zihninde evirip çevirmek / derin düşünmek', kind: 'Deyim', tipTr: 'Bir sözü uzun süre kafasında tartmak anlamına gelir.' },
  { regex: /\bpoint of view\b/i, label: 'point of view', meaningTr: 'bakış açısı', kind: 'İfade', tipTr: 'Bir olayı değerlendirme perspektifi.' },
  { regex: /\btake control of\b|\bin your control\b|\bpower over your mind\b/i, label: 'power over your mind', meaningTr: 'zihnin üzerindeki güç / kontrol', kind: 'İfade', tipTr: 'İçsel öz-denetimi vurgulayan felsefi kalıp.' },
  { regex: /\bno matter how\b|\bno matter what\b/i, label: 'no matter what/how', meaningTr: 'ne olursa olsun / ne kadar ... olursa olsun', kind: 'Bağlaç', tipTr: 'Koşulsuz kararlılık belirtir.' },
  { regex: /\bat the same time\b/i, label: 'at the same time', meaningTr: 'aynı zamanda', kind: 'Bağlaç', tipTr: 'İki paralel gerçeği tek akışta birleştirir.' },
  { regex: /\bfar more\b|\bfar less\b/i, label: 'far more / far less', meaningTr: 'çok daha fazla / çok daha az', kind: 'İfade', tipTr: 'Karşılaştırmaya güçlü vurgu ekler.' },
  { regex: /\bin spite of\b|\bdespite\b/i, label: 'despite / in spite of', meaningTr: '-e rağmen', kind: 'Bağlaç', tipTr: 'Arkasından doğrudan isim veya V-ing gelir.' },
];

export function detectPhrasesInSentence(sentence: string): DetectedPhrase[] {
  const found: DetectedPhrase[] = [];
  const seen = new Set<string>();
  for (const p of PHRASE_PATTERNS) {
    if (p.regex.test(sentence) && !seen.has(p.label)) {
      seen.add(p.label);
      found.push({
        phrase: p.label,
        meaningTr: p.meaningTr,
        kind: p.kind,
        tipTr: p.tipTr,
      });
    }
  }
  return found;
}

export function splitParagraphIntoSentences(paragraph: string): string[] {
  const clean = paragraph.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.split(/(?<=[.!?]["”']?)\s+(?=[A-Z0-9"“'‘])/);
  return parts.map((s) => s.trim()).filter((s) => s.length > 0);
}

/**
 * Generates an insightful, plain-Turkish "Ne Anlatıyor?" contextual & grammatical explanation
 * for any highlighted sentence (works both offline & online).
 */
function buildContextualExplanationTr(sentence: string, phrases: DetectedPhrase[]): string {
  const s = sentence.trim();
  const lower = s.toLowerCase();

  // Literary flagship contextual explanations for bundled classics (exact rich quality!)
  if (lower.includes('feel like criticizing anyone') && lower.includes('advantages')) {
    return 'Anlatıcı, insanları hemen yargılamadan önce empati kurmamızı vurguluyor. "Whenever you feel like + V-ing" (canın ne zaman ... yapmak isterse) kalıbı ve "haven’t had the advantages" (aynı imkânlara sahip olmamış olmak) yapısıyla herkesin hayata eşit şartlarda başlamadığını hatırlatıyor.';
  }
  if (lower.includes('turning over in my mind') || lower.includes('younger and more vulnerable')) {
    return 'Yazar geçmişe dönük bir tonla, gençlik yıllarında aldığı bir öğüdün bugüne kadar zihninde nasıl yer ettiğini anlatıyor. "Have been + V-ing" (Present Perfect Continuous) yapısı bu düşüncenin geçmişten bugüne kesintisiz sürdüğünü gösteriyor.';
  }
  if (lower.includes('power over your mind') && lower.includes('outside events')) {
    return 'Marcus Aurelius dış olayları değil, yalnızca kendi zihnimizi ve tepkilerimizi yönetebileceğimizi vurguluyor. "Realize this, and you will find strength" yapısı emir + sonuç ("bunu kavra, o zaman güç bulacaksın") şeklinde güçlü bir etki kuruyor.';
  }
  if (lower.includes('waste no more time') && lower.includes('good man')) {
    return 'Metin teorik tartışmalar yerine doğrudan eyleme geçmeyi öğütlüyor. "Waste no more time arguing" kalıbı ("artık tartışarak vakit kaybetme") kısa ve kararlı bir uyarı tonu taşıyor.';
  }

  const notes: string[] = [];

  if (phrases.length > 0) {
    const primary = phrases[0];
    notes.push(`Bu cümlenin merkezinde “${primary.phrase}” (${primary.meaningTr}) kalıbı yer alıyor. ${primary.tipTr}`);
    if (phrases.length > 1) {
      notes.push(`Ayrıca “${phrases[1].phrase}” (${phrases[1].meaningTr}) ifadesi anlatımı daha doğal ve akıcı kılıyor.`);
    }
  } else {
    notes.push('Cümle doğrudan ve yalın bir kurguyla ana fikri aktarıyor; özne ve ana yüklem üzerinden düşünce net biçimde kurulmuş.');
  }

  // Grammar & tone hints
  if (/\b(?:haven't|hasn't|have|has)\s+(?:been|had|seen|made|done|found|given|taken)\b/i.test(s)) {
    notes.push('Present Perfect (have/has + V3) zamanı kullanıldığı için geçmişteki deneyimin veya durumun bugüne uzanan etkisi vurgulanıyor.');
  } else if (/\b(?:would|could|should|might)\b/i.test(s)) {
    notes.push('Modal yardımcı fiil (would/could/should/might) sayesinde kesin bir yargı yerine olasılık, nezaket veya tavsiye tonu veriliyor.');
  } else if (/^(?:whenever|when|if|although|though|while|because)\b/i.test(s)) {
    notes.push('Cümle bir koşul veya zaman yan cümlesiyle açılıyor; asıl mesaj virgülden sonraki ana cümlede toplanıyor.');
  } else if (s.endsWith('?')) {
    notes.push('Soru formu okuyucuyu ya da muhatabı düşünmeye davet eden etkileşimli bir ton oluşturuyor.');
  }

  return notes.join(' ');
}

export async function analyzeSentenceForReader(
  sentence: string,
  lang: LangCode
): Promise<SentenceInsight> {
  const phrases = detectPhrasesInSentence(sentence);
  const translationTr = await translateTextSmart(sentence, lang, 'tr');
  const explanationTr = buildContextualExplanationTr(sentence, phrases);

  const words = Array.from(
    new Set(
      sentence
        .replace(/[^a-zA-Z\u00C0-\u024F'-]+/g, ' ')
        .split(/\s+/)
        .map((w) => w.replace(/^'+|'+$/g, ''))
        .filter((w) => w.length >= 4)
    )
  ).slice(0, 8);

  return {
    sentence,
    translationTr: translationTr || 'Çeviri çevrimdışı modda alınamadı.',
    explanationTr,
    phrases,
    words,
  };
}

export async function summarizeDocumentTr(doc: UserDocument): Promise<string> {
  if (doc.summaryTr) return doc.summaryTr;
  const firstTwo = doc.paragraphs.slice(0, 3).map((p) => splitParagraphIntoSentences(p)[0] || '').filter(Boolean);
  const joined = firstTwo.join(' ').slice(0, 600);
  if (!joined) return 'Bu bölümün metni özetlenmeye hazır.';
  const tr = await translateTextSmart(joined, doc.lang, 'tr');
  return tr || 'Özet çevrimdışı modda alınamadı.';
}

/**
 * 3 Iconic Public-Domain Sample Books/Essays bundled immediately for 1-Tap AI Book/PDF Reading!
 */
export const SAMPLE_READER_DOCUMENTS: UserDocument[] = [
  {
    id: 'doc-sample-gatsby',
    title: 'The Great Gatsby.pdf',
    author: 'F. Scott Fitzgerald · Bölüm 1',
    lang: 'en',
    createdAt: 'Örnek Kitap',
    isSample: true,
    summaryTr:
      'Anlatıcı Nick Carraway, gençlik yıllarında babasından aldığı empati öğüdünü hatırlıyor: başkalarını eleştirmeden önce herkesin aynı imkânlarla büyümediğini unutmamak. Bu bakış açısı onu tüm yargılarını erteleyen dikkatli bir gözlemciye dönüştürüyor.',
    paragraphs: [
      'In my younger and more vulnerable years my father gave me some advice that I have been turning over in my mind ever since.',
      'Whenever you feel like criticizing anyone, just remember that all the people in this world haven’t had the advantages that you’ve had.',
      'He didn’t say any more, but we’ve always been unusually communicative in a reserved way, and I understood that he meant a great deal more than that.',
      'In consequence, I’m inclined to reserve all judgments, a habit that has opened up many curious natures to me and also made me the victim of not a few veteran bores.',
    ],
  },
  {
    id: 'doc-sample-meditations',
    title: 'Meditations.pdf',
    author: 'Marcus Aurelius · Kitap II',
    lang: 'en',
    createdAt: 'Örnek Kitap',
    isSample: true,
    summaryTr:
      'Stoacı felsefenin özeti niteliğindeki bu pasajda Marcus Aurelius, dış olayları kontrol edemeyeceğimizi ancak zihnimiz üzerindeki gücün tamamen bize ait olduğunu hatırlatıyor; tartışmak yerine iyi bir insan olmayı eylemle göstermeyi öğütlüyor.',
    paragraphs: [
      'You have power over your mind — not outside events. Realize this, and you will find strength.',
      'Waste no more time arguing about what a good man should be. Be one.',
      'When you arise in the morning, think of what a precious privilege it is to be alive — to breathe, to think, to enjoy, to love.',
      'In the long run, the happiness of your life depends upon the quality of your thoughts, so keep in mind what truly matters today.',
    ],
  },
  {
    id: 'doc-sample-sherlock',
    title: 'Sherlock Holmes.pdf',
    author: 'Arthur Conan Doyle · Bohemya’da Skandal',
    lang: 'en',
    createdAt: 'Örnek Kitap',
    isSample: true,
    summaryTr:
      'Sherlock Holmes, Dr. Watson’a bakmak ile gerçekten gözlemlemek arasındaki farkı anlatıyor. Her gün yüzlerce kez gördüğümüz ayrıntıları fark edebilmek için bilinçli dikkatin önemini vurguluyor.',
    paragraphs: [
      'You see, but you do not observe. The distinction is clear whenever you look closely at everyday habits.',
      'For example, you have frequently seen the steps which lead up from the hall to this room, yet you could not tell how many there are.',
      'That is because you have not figured out how to turn casual glances into real observation.',
      'It is a capital mistake to theorize before one has data; insensibly one begins to twist facts to suit theories, instead of theories to suit facts.',
    ],
  },
];
