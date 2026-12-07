#!/usr/bin/env node
/**
 * Liravo (com.tahafirat.liravo) — End-to-End App Store Connect REST API Automation
 * Zero external dependencies (Node 24 built-in crypto + fetch).
 *
 * Flags:
 *   --register-bundle-only : Register Bundle ID (com.tahafirat.liravo) only
 *   --sync-metadata        : Sync TR/EN metadata, categories, 4+ age rating, review notes, 20 screenshots
 *   --attach-and-submit    : Wait for VALID build, attach to 1.0.0, and submit for Apple Review
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const BUNDLE_ID = 'com.tahafirat.liravo';
const APP_NAME_BUNDLE = 'Liravo iOS';
const PUBLIC_BASE_URL = 'https://tahafirat.github.io/liravo';
const PRIVACY_URL = `${PUBLIC_BASE_URL}/privacy.html`;
const SUPPORT_URL = `${PUBLIC_BASE_URL}/`;

const KEY_ID = process.env.APP_STORE_CONNECT_KEY_ID || 'N7XD86ZSMH';
const ISSUER_ID = process.env.APP_STORE_CONNECT_ISSUER_ID || 'c4346abc-087b-4e87-a020-6737592faa26';
const DEFAULT_P8 = 'C:\\Users\\Taha\\Desktop\\nepisirsem\\apple_certs\\AuthKey_N7XD86ZSMH.p8';

const PRIVATE_KEY_PEM = (
  process.env.APP_STORE_CONNECT_API_KEY ||
  (fs.existsSync(DEFAULT_P8) ? fs.readFileSync(DEFAULT_P8, 'utf8') : '')
).trim();

if (!PRIVATE_KEY_PEM) {
  console.error('Missing App Store Connect .p8 private key.');
  process.exit(1);
}

const b64u = (buf) =>
  Buffer.from(buf).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

let cachedJwt = '';
let cachedJwtExp = 0;

function getJwt() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && now < cachedJwtExp - 60) return cachedJwt;
  const h = b64u(JSON.stringify({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }));
  const p = b64u(JSON.stringify({ iss: ISSUER_ID, iat: now - 10, exp: now + 900, aud: 'appstoreconnect-v1' }));
  const sig = crypto.sign('sha256', Buffer.from(`${h}.${p}`), {
    key: PRIVATE_KEY_PEM,
    dsaEncoding: 'ieee-p1363',
  });
  cachedJwt = `${h}.${p}.${b64u(sig)}`;
  cachedJwtExp = now + 900;
  return cachedJwt;
}

async function asc(method, endpoint, body = undefined) {
  const url = endpoint.startsWith('http')
    ? endpoint
    : `https://api.appstoreconnect.apple.com/v1${endpoint}`;
  const headers = {
    Authorization: `Bearer ${getJwt()}`,
    Accept: 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`ASC ${method} ${endpoint} -> HTTP ${res.status}: ${text.slice(0, 600)}`);
  }
  return json;
}

const INFO_LOCALIZATIONS = {
  tr: {
    name: 'Liravo: Sesli Dil & Hikâye',
    subtitle: 'Sesli Hikâye, Konuş & Kelime',
    privacyPolicyUrl: PRIVACY_URL,
  },
  'en-US': {
    name: 'Liravo: Language & Stories',
    subtitle: 'Bilingual Audio, Speak & Quiz',
    privacyPolicyUrl: PRIVACY_URL,
  },
};

const TARGET_VERSION = '1.4.0';

const VERSION_LOCALIZATIONS = {
  tr: {
    whatsNew: [
      '• Kristal Netliğinde Doğal Türkçe Seslendirme: Çevrimiçi stüdyo kalitesinde 4 sade konuşma sesi (Ses 1–4) ve uçak modu için hafif Türkçe-yerel çevrimdışı ses yedeği ile okuma hataları tamamen giderildi.',
      '• Canlı Hikâye İlerleme Çubuğu: Dinle ekranında sesle anlık senkronize akan, dokunarak cümleye atlayabileceğin gerçek zamanlı okuma çubuğu eklendi.',
      '• Gelişmiş AI Konuşma Analizi: Art arda soru sormayan doğal sohbet akışı ve her cevabı soruya uygunluk, doğallık ve dilbilgisi yönünden denetleyen detaylı analiz kartı.',
      '• Yenilenen Ana Sayfa & Kapsamlı Ayarlar: Haftalık 7 günlük seri takvimi, sesli Günün Kalıbı kartı, güncel haber şeridi, okuma hızı, yazı boyutu, oto-ilerletme ve önbellek temizleme ayarları.',
    ].join('\n'),
    description: [
      'Liravo, İngilizce, İspanyolca, Almanca ve Japonca dillerini günde yalnızca 15 dakikalık sakin, reklamsız ve odaklı bir akışla doğal biçimde öğrenmeni sağlar.',
      '',
      'Neden Liravo?',
      '• PDF & Makale AI Okuyucu: Cihazından kendi PDF veya metin dosyanı ekle ya da herhangi bir makale yapıştır. Liravo kalıplaşmış deyimleri otomatik algılar; herhangi bir cümleye dokunduğunda anlık çeviri, "Ne Anlatıyor?" bağlam açıklaması, bölüm özeti ve tek dokunuşla kelime kaydetme sunar.',
      '• Çift Dilli Sesli Hikâyeler & Haberler: Teknoloji, Dünya, Bilim, Ekonomi, Kültür, Spor ve dünya klasikleri koleksiyonlarını doğal stüdyo sesleriyle yukarı kayan akıllı metin eşliğinde dinle.',
      '• Cümle Tekrarı & Bölüm Testi: Zorlandığın cümleyi döngüye al, konuşma hızını seviyene göre (Başlangıç, Orta, İleri) ayarla ve her bölümün sonunda 3 soruluk anlama testini çöz.',
      '• Rehberli Konuşma Görevleri: Kafe, Seyahat, İş, Havalimanı ve Gündem senaryolarında doğal konuşma pratiği yap, anlık telaffuz skoru ve daha doğal ifade önerileri al.',
      '• Akıllı Kelime Hafızası & 2 dk Quiz: Kaydettiğin kelimeleri tek kaydırmayla yönet, aralıklı tekrar kartları veya 4 şıklı hızlı testlerle kalıcı hale getir.',
      '• Hesap Yok, Reklam Yok, Çevrimdışı Çalışır: İlerlemen yalnızca cihazında saklanır; uçak modunda dahi PDF okuyucu, hikâyeler, konuşma pratiği ve kelime testleri eksiksiz çalışır.',
    ].join('\n'),
    keywords: 'ingilizce,dil öğrenme,pdf okuyucu,sesli hikaye,kelime ezber,konuşma pratiği,çeviri,quiz,almanca',
    promotionalText: 'Kendi PDF veya makaleni AI açıklamalarıyla oku, çift dilli sesli hikâye ve haberleri dinle, 2 dakikalık testlerle kalıcı öğren.',
    supportUrl: SUPPORT_URL,
    marketingUrl: SUPPORT_URL,
  },
  'en-US': {
    whatsNew: [
      '• Crystal-Clear Broadcast Turkish Narration: Upgraded to studio-grade Turkish neural voices across 4 clean presets (Voice 1–4) with lightweight Turkish-native offline fallback.',
      '• Live Synchronized Story Stepper: Replaced the static bar on the Listening screen with an interactive, audio-synced sentence progress stepper.',
      '• Smarter AI Speaking Coach & Relevance Check: Natural conversation cadence without endless back-to-back questions, plus real answer relevance, grammar, and acoustic clarity analysis.',
      '• Upgraded Home & Comprehensive Settings: Added 7-day weekly streak calendar, interactive Word of the Day audio card, live news strip, reading font size, default speed, auto-advance, and audio cache controls.',
    ].join('\n'),
    description: [
      'Liravo helps you acquire English, Spanish, German, and Japanese naturally in just 15 calm, ad-free minutes a day.',
      '',
      'Key Features:',
      '• AI PDF & Article Reader: Upload your own PDF or TXT files directly on-device or paste any article. Liravo automatically detects idioms and key phrases; tap any sentence for instant translation, clear contextual explanation, chapter summary, and one-tap vocabulary saving.',
      '• Bilingual Audio Stories & Editorial News: Listen to curated Technology, World, Science, Business, Culture, Sport, and timeless classic stories with an upward-gliding teleprompter reader and natural studio voices.',
      '• Sentence Loop & Mini-Quiz: Repeat any tricky line for shadowing, adjust speaking tier (Beginner, Intermediate, Advanced), and test comprehension with a 3-question end-of-story quiz.',
      '• Guided Speaking Missions: Practice real-life dialogues across Cafe, Travel, Work, Airport, and News scenarios with instant natural phrasing feedback and pronunciation score.',
      '• Smart Vocabulary Vault & 2-Min Quiz: Manage words with tactile swipe-to-delete + Undo, spaced-repetition flashcards, and 4-option micro-quizzes.',
      '• Privacy First & Offline Ready: No account required, zero ads, zero tracking. Your documents and progress stay on your device and work even in Airplane Mode.',
    ].join('\n'),
    keywords: 'language learning,pdf reader,bilingual stories,audiobook,vocabulary,speaking,flashcards,quiz',
    promotionalText: 'Read your own PDFs and articles with instant sentence explanations, listen to bilingual audio stories, and master vocabulary fast.',
    supportUrl: SUPPORT_URL,
    marketingUrl: SUPPORT_URL,
  },
};

const REVIEWER_NOTES = [
  'Thank you for reviewing Liravo! No account, sign-in, or subscription is required — the app is 100% free and works fully offline.',
  '',
  'Quick Verification Guide (works even in Airplane Mode):',
  '1. Home (Ana Sayfa): Tap the Spotlight Hero card ("Başla" / "Devam Et") to launch the bilingual audio story player, tap "PDF Oku" to open the on-device PDF & Article AI Reader, or tap the Daily Goal card to adjust target minutes (10-30 min) and CEFR level (A1-B2).',
  '2. AI PDF & Article Reader ("PDF Oku"): Opens bundled public-domain "The Great Gatsby.pdf" (plus Meditations & Sherlock Holmes). Tap any sentence to see instant translation, contextual explanation ("Ne Anlatıyor?"), auto-detected idioms, chapter summary ("Bölümü Özetle"), and one-tap "Kelime Kaydet". Tap the "+" icon to upload any local .pdf/.txt file (parsed 100% on-device) or paste any article.',
  '3. Bilingual Audio Player (Dinle): Tap "Dinle" to hear natural narration powered by on-device Turkish neural TTS + studio English voices (with offline native iOS fallback and background audio support), switch modes (Çevirili / Parça Parça / Sadece Dil), tap any word for instant multi-sense Turkish translation + save, toggle sentence repeat, and take the 3-question end-of-story quiz.',
  '4. Explore (Keşfet) & Widgets: Browse curated bilingual articles plus live BBC & The Guardian feeds across Technology, World, Science, Business, Culture, Sport, and World Stories. You can also add the "Günün Kalıbı" and "Canlı Haber Manşeti" widgets to the Lock Screen or Home Screen and tap them to deep-link directly into Liravo.',
  '5. Guided Speaking Practice (Konuş) & Vocabulary (Kelimelerim): Practice 5 real-life speaking missions, swipe any word left/right to delete with Undo, and run flashcards or 4-option micro-quizzes.',
  '',
  'Originality & Privacy: Liravo is custom-built from scratch with original bundled public-domain stories, on-device PDF parsing, spaced-repetition scheduling, zero tracking, and zero third-party ad SDKs.',
].join('\n');

async function ensureBundleId() {
  const existing = await asc('GET', `/bundleIds?filter[identifier]=${encodeURIComponent(BUNDLE_ID)}&filter[platform]=IOS`);
  const found = (existing.data || []).find((b) => b.attributes?.identifier === BUNDLE_ID);
  if (found) {
    console.log(`[ASC] Bundle ID already exists: ${found.id} (${BUNDLE_ID})`);
    return found.id;
  }
  const created = await asc('POST', '/bundleIds', {
    data: {
      type: 'bundleIds',
      attributes: {
        identifier: BUNDLE_ID,
        name: APP_NAME_BUNDLE,
        platform: 'IOS',
      },
    },
  });
  console.log(`[ASC] Registered Bundle ID: ${created.data.id} (${BUNDLE_ID})`);
  return created.data.id;
}

async function findApp() {
  const res = await asc('GET', `/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}`);
  return (res.data || [])[0] || null;
}

async function syncAppMetadataAndScreenshots(app, replaceScreenshots = false) {
  const appId = app.id;
  console.log(`[ASC] Syncing App ID ${appId} (${app.attributes.name})...`);

  // 1. Update App Content Rights (no third-party copyrighted content)
  try {
    await asc('PATCH', `/apps/${appId}`, {
      data: {
        type: 'apps',
        id: appId,
        attributes: {
          contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT',
        },
      },
    });
    console.log('[ASC] Set contentRightsDeclaration = DOES_NOT_USE_THIRD_PARTY_CONTENT');
  } catch (e) {
    console.warn('[ASC] Content rights note:', e.message);
  }

  // 2. Find or Create editable App Store Version (1.1.0) BEFORE updating appInfo
  const versions = await asc('GET', `/apps/${appId}/appStoreVersions?filter[platform]=IOS`);
  let editableVer = (versions.data || []).find((v) =>
    ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED'].includes(v.attributes?.appStoreState)
  );

  if (!editableVer) {
    console.log(`[ASC] Creating new iOS App Store Version ${TARGET_VERSION}...`);
    const createdVer = await asc('POST', '/appStoreVersions', {
      data: {
        type: 'appStoreVersions',
        attributes: {
          platform: 'IOS',
          versionString: TARGET_VERSION,
          copyright: '© 2026 Taha Fırat',
          releaseType: 'AFTER_APPROVAL',
        },
        relationships: {
          app: { data: { type: 'apps', id: appId } },
        },
      },
    });
    editableVer = createdVer.data;
    console.log(`[ASC] Created version ${TARGET_VERSION} (id=${editableVer.id})`);
  }

  const versionId = editableVer.id;
  console.log(`[ASC] Editable version: ${versionId} (${editableVer.attributes.versionString}, state=${editableVer.attributes.appStoreState})`);

  await asc('PATCH', `/appStoreVersions/${versionId}`, {
    data: {
      type: 'appStoreVersions',
      id: versionId,
      attributes: {
        versionString: TARGET_VERSION,
        copyright: '© 2026 Taha Fırat',
        releaseType: 'AFTER_APPROVAL',
      },
    },
  });

  // 3. Configure Primary (EDUCATION) & Secondary (BOOKS) Categories + AppInfo Localizations (only if an editable appInfo exists)
  const appInfos = await asc('GET', `/apps/${appId}/appInfos`);
  const editableInfo = (appInfos.data || []).find((i) =>
    ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'DEVELOPER_REJECTED', 'REJECTED'].includes(
      i.attributes?.appStoreState
    )
  );

  if (editableInfo) {
    try {
      await asc('PATCH', `/appInfos/${editableInfo.id}`, {
        data: {
          type: 'appInfos',
          id: editableInfo.id,
          relationships: {
            primaryCategory: { data: { type: 'appCategories', id: 'EDUCATION' } },
            secondaryCategory: { data: { type: 'appCategories', id: 'BOOKS' } },
          },
        },
      });
      console.log('[ASC] Updated categories: EDUCATION + BOOKS');
    } catch (e) {
      console.warn('[ASC] Categories note:', e.message);
    }

    const existingInfoLocs = await asc('GET', `/appInfos/${editableInfo.id}/appInfoLocalizations`);
    const infoLocByLocale = new Map(
      (existingInfoLocs.data || []).map((l) => [l.attributes.locale, l])
    );

    for (const [locale, attrs] of Object.entries(INFO_LOCALIZATIONS)) {
      const existingLoc = infoLocByLocale.get(locale);
      if (existingLoc) {
        await asc('PATCH', `/appInfoLocalizations/${existingLoc.id}`, {
          data: { type: 'appInfoLocalizations', id: existingLoc.id, attributes: attrs },
        });
        console.log(`[ASC] Updated appInfoLocalization (${locale})`);
      } else {
        await asc('POST', '/appInfoLocalizations', {
          data: {
            type: 'appInfoLocalizations',
            attributes: { locale, ...attrs },
            relationships: {
              appInfo: { data: { type: 'appInfos', id: editableInfo.id } },
            },
          },
        });
        console.log(`[ASC] Created appInfoLocalization (${locale})`);
      }
    }

    // Age Rating Declaration (Apple 2026 complete 4+ schema — all NONE / false)
    try {
      const ageRes = await asc('GET', `/appInfos/${editableInfo.id}/ageRatingDeclaration`);
      const ageId = ageRes.data?.id;
      if (ageId) {
        await asc('PATCH', `/ageRatingDeclarations/${ageId}`, {
          data: {
            type: 'ageRatingDeclarations',
            id: ageId,
            attributes: {
              advertising: false,
              ageAssurance: false,
              alcoholTobaccoOrDrugUseOrReferences: 'NONE',
              contests: 'NONE',
              gambling: false,
              gamblingSimulated: 'NONE',
              gunsOrOtherWeapons: 'NONE',
              healthOrWellnessTopics: false,
              horrorOrFearThemes: 'NONE',
              lootBox: false,
              matureOrSuggestiveThemes: 'NONE',
              medicalOrTreatmentInformation: 'NONE',
              messagingAndChat: false,
              parentalControls: false,
              profanityOrCrudeHumor: 'NONE',
              sexualContentGraphicAndNudity: 'NONE',
              sexualContentOrNudity: 'NONE',
              socialMedia: false,
              unrestrictedWebAccess: false,
              userGeneratedContent: false,
              violenceCartoonOrFantasy: 'NONE',
              violenceRealistic: 'NONE',
              violenceRealisticProlongedGraphicOrSadistic: 'NONE',
            },
          },
        });
        console.log('[ASC] Set Age Rating Declaration = 4+ (2026 schema)');
      }
    } catch (e) {
      console.warn('[ASC] Age rating note:', e.message);
    }
  } else {
    console.log('[ASC] AppInfo already approved/live; skipping locked appInfo edits.');
  }

  // 5. Version Localizations (TR & en-US) + Screenshots
  const existingVerLocs = await asc('GET', `/appStoreVersions/${versionId}/appStoreVersionLocalizations`);
  const verLocByLocale = new Map(
    (existingVerLocs.data || []).map((l) => [l.attributes.locale, l])
  );

  for (const [locale, attrs] of Object.entries(VERSION_LOCALIZATIONS)) {
    let locId = verLocByLocale.get(locale)?.id;
    if (locId) {
      await asc('PATCH', `/appStoreVersionLocalizations/${locId}`, {
        data: { type: 'appStoreVersionLocalizations', id: locId, attributes: attrs },
      });
      console.log(`[ASC] Updated appStoreVersionLocalization (${locale})`);
    } else {
      const created = await asc('POST', '/appStoreVersionLocalizations', {
        data: {
          type: 'appStoreVersionLocalizations',
          attributes: { locale, ...attrs },
          relationships: {
            appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } },
          },
        },
      });
      locId = created.data.id;
      console.log(`[ASC] Created appStoreVersionLocalization (${locale})`);
    }

    // Upload iPhone 6.7"/6.9" + iPad Pro 13" screenshots
    const sets = [
      { displayType: 'APP_IPHONE_67', dir: path.join(ROOT, 'store_assets', 'screenshots', locale) },
      { displayType: 'APP_IPAD_PRO_3GEN_129', dir: path.join(ROOT, 'store_assets', 'screenshots', `ipad_${locale}`) },
    ];

    const existingSetsRes = await asc('GET', `/appStoreVersionLocalizations/${locId}/appScreenshotSets`);
    const existingSetMap = new Map(
      (existingSetsRes.data || []).map((s) => [s.attributes.screenshotDisplayType, s.id])
    );

    for (const s of sets) {
      if (!fs.existsSync(s.dir)) continue;
      let setId = existingSetMap.get(s.displayType);
      if (!setId) {
        const createdSet = await asc('POST', '/appScreenshotSets', {
          data: {
            type: 'appScreenshotSets',
            attributes: { screenshotDisplayType: s.displayType },
            relationships: {
              appStoreVersionLocalization: {
                data: { type: 'appStoreVersionLocalizations', id: locId },
              },
            },
          },
        });
        setId = createdSet.data.id;
      }

      const existingShots = await asc('GET', `/appScreenshotSets/${setId}/appScreenshots`);
      if (!replaceScreenshots && (existingShots.data || []).length >= 5) {
        console.log(`[ASC] Skipping ${locale}/${s.displayType} (already has ${existingShots.data.length} screenshots)`);
        continue;
      }
      // Clear existing screenshots before uploading fresh clean set
      for (const oldShot of existingShots.data || []) {
        await asc('DELETE', `/appScreenshots/${oldShot.id}`).catch(() => undefined);
      }

      const files = fs.readdirSync(s.dir).filter((f) => f.endsWith('.png')).sort();
      for (const fname of files) {
        const fpath = path.join(s.dir, fname);
        const buf = fs.readFileSync(fpath);
        const md5 = crypto.createHash('md5').update(buf).digest('hex');

        const reserve = await asc('POST', '/appScreenshots', {
          data: {
            type: 'appScreenshots',
            attributes: { fileSize: buf.length, fileName: fname },
            relationships: {
              appScreenshotSet: { data: { type: 'appScreenshotSets', id: setId } },
            },
          },
        });
        const shotId = reserve.data.id;
        for (const op of reserve.data.attributes.uploadOperations || []) {
          const chunk = buf.subarray(op.offset, op.offset + op.length);
          const headers = {};
          for (const h of op.requestHeaders || []) headers[h.name] = h.value;
          const upRes = await fetch(op.url, { method: op.method, headers, body: chunk });
          if (!upRes.ok) throw new Error(`Screenshot chunk upload failed: ${upRes.status}`);
        }
        await asc('PATCH', `/appScreenshots/${shotId}`, {
          data: {
            type: 'appScreenshots',
            id: shotId,
            attributes: { uploaded: true, sourceFileChecksum: md5 },
          },
        });
        console.log(`[ASC] Uploaded screenshot ${locale}/${s.displayType}/${fname}`);
      }
    }
  }

  // 6. App Review Details (Contact + Reviewer Notes, demoAccountRequired: false)
  const reviewAttrs = {
    contactFirstName: 'Taha',
    contactLastName: 'Firat',
    contactPhone: '+905444266440',
    contactEmail: 'tahafirat3365@gmail.com',
    demoAccountRequired: false,
    notes: REVIEWER_NOTES,
  };
  let existingRevId = null;
  try {
    const revDetail = await asc('GET', `/appStoreVersions/${versionId}/appStoreReviewDetail`);
    existingRevId = revDetail?.data?.id || null;
  } catch {
    existingRevId = null;
  }
  if (existingRevId) {
    await asc('PATCH', `/appStoreReviewDetails/${existingRevId}`, {
      data: { type: 'appStoreReviewDetails', id: existingRevId, attributes: reviewAttrs },
    });
    console.log('[ASC] Updated appStoreReviewDetail');
  } else {
    await asc('POST', '/appStoreReviewDetails', {
      data: {
        type: 'appStoreReviewDetails',
        attributes: reviewAttrs,
        relationships: {
          appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } },
        },
      },
    });
    console.log('[ASC] Created appStoreReviewDetail');
  }

  return versionId;
}

async function cancelActiveSubmissionsIfAny(app) {
  const subs = await asc('GET', `/apps/${app.id}/reviewSubmissions?filter[state]=WAITING_FOR_REVIEW,IN_REVIEW,READY_FOR_REVIEW`);
  for (const s of subs.data || []) {
    console.log(`[ASC] Canceling active reviewSubmission ${s.id} (state=${s.attributes?.state})...`);
    await asc('PATCH', `/reviewSubmissions/${s.id}`, {
      data: { type: 'reviewSubmissions', id: s.id, attributes: { canceled: true } },
    });
  }
  if ((subs.data || []).length > 0) {
    for (let i = 0; i < 12; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      const vers = await asc('GET', `/apps/${app.id}/appStoreVersions?filter[platform]=IOS`);
      const v = (vers.data || [])[0];
      console.log(`[ASC] Version state after cancel: ${v?.attributes?.appStoreState}`);
      if (['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED'].includes(v?.attributes?.appStoreState)) {
        break;
      }
    }
  }
}

async function attachBuildAndSubmit(app, versionId, minBuildNum = 0) {
  const appId = app.id;
  console.log(`[ASC] Waiting for VALID iOS build (minBuild >= ${minBuildNum})...`);
  let validBuild = null;
  for (let i = 0; i < 40; i++) {
    const builds = await asc('GET', `/builds?filter[app]=${appId}&sort=-uploadedDate&limit=5`);
    const latest = (builds.data || []).find((b) => Number(b.attributes?.version || 0) >= minBuildNum);
    if (latest) {
      console.log(
        `[ASC] Matching build: ${latest.id} build=${latest.attributes.version} state=${latest.attributes.processingState}`
      );
      if (latest.attributes.processingState === 'VALID') {
        validBuild = latest;
        break;
      }
      if (latest.attributes.processingState === 'INVALID') {
        throw new Error(`Build ${latest.id} marked INVALID by Apple.`);
      }
    } else {
      console.log(`[ASC] Build >= ${minBuildNum} not visible yet, retrying in 15s...`);
    }
    await new Promise((r) => setTimeout(r, 15000));
  }
  if (!validBuild) throw new Error('Timed out waiting for VALID build.');

  // Ensure Export Compliance (usesNonExemptEncryption = false) on the build
  try {
    await asc('PATCH', `/builds/${validBuild.id}`, {
      data: {
        type: 'builds',
        id: validBuild.id,
        attributes: { usesNonExemptEncryption: false },
      },
    });
  } catch {
    // ignore if already declared via Info.plist
  }

  await asc('PATCH', `/appStoreVersions/${versionId}/relationships/build`, {
    data: { type: 'builds', id: validBuild.id },
  });
  console.log(`[ASC] Attached build ${validBuild.id} to version ${versionId}`);

  // Create reviewSubmission + attach item + submit
  const sub = await asc('POST', '/reviewSubmissions', {
    data: {
      type: 'reviewSubmissions',
      attributes: { platform: 'IOS' },
      relationships: { app: { data: { type: 'apps', id: appId } } },
    },
  });
  const subId = sub.data.id;
  await asc('POST', '/reviewSubmissionItems', {
    data: {
      type: 'reviewSubmissionItems',
      relationships: {
        reviewSubmission: { data: { type: 'reviewSubmissions', id: subId } },
        appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } },
      },
    },
  });
  const submitted = await asc('PATCH', `/reviewSubmissions/${subId}`, {
    data: { type: 'reviewSubmissions', id: subId, attributes: { submitted: true } },
  });
  console.log(`[ASC] SUBMITTED FOR REVIEW! state=${submitted.data?.attributes?.state}`);
}

async function main() {
  const argv = process.argv.slice(2);
  const args = new Set(argv);
  const minBuildArg = argv.find((a) => a.startsWith('--min-build='));
  const minBuildNum = minBuildArg ? Number(minBuildArg.split('=')[1]) || 0 : 0;

  await ensureBundleId();
  if (args.has('--register-bundle-only')) return;

  const app = await findApp();
  if (!app) {
    console.error(`[ASC] App record for ${BUNDLE_ID} does not exist yet. Create it once in App Store Connect UI.`);
    process.exit(2);
  }

  if (args.has('--cancel-waiting-first')) {
    await cancelActiveSubmissionsIfAny(app);
  }

  let versionId = null;
  if (args.has('--sync-metadata') || args.has('--attach-and-submit')) {
    versionId = await syncAppMetadataAndScreenshots(app, args.has('--replace-screenshots'));
  }
  if (args.has('--attach-and-submit') && versionId) {
    await attachBuildAndSubmit(app, versionId, minBuildNum);
  }
}

main().catch((err) => {
  console.error('[ASC ERROR]', err.message);
  process.exit(1);
});
