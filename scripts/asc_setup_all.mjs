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

const VERSION_LOCALIZATIONS = {
  tr: {
    description: [
      'Liravo, İngilizce, İspanyolca, Almanca ve Japonca dillerini günde yalnızca 15 dakikalık sakin, reklamsız ve odaklı bir akışla doğal biçimde öğrenmeni sağlar.',
      '',
      'Neden Liravo?',
      '• Çift Dilli Sesli Hikâyeler: Dünya edebiyatı ve klasik halk hikâyelerini yukarı kayan akıllı metinle dinle; tek dokunuşla herhangi bir kelimenin Türkçe anlamını gör ve kaydet.',
      '• Cümle Tekrarı & Bölüm Testi: Zorlandığın cümleyi döngüye al, konuşma hızını seviyene göre (Başlangıç, Orta, İleri) ayarla ve her hikâyenin sonunda 3 soruluk anlama testini çöz.',
      '• Kendi Metnini Ekle: İstediğin makaleyi, hikâyeyi veya notu yapıştır; Liravo anında çift dilli sesli bölüme dönüştürsün.',
      '• Rehberli Konuşma Görevleri: Kafe, Seyahat, İş, Havalimanı ve Gündem senaryolarında doğal konuşma pratiği yap, anlık telaffuz skoru ve daha doğal ifade önerileri al.',
      '• Akıllı Kelime Hafızası & 2 dk Quiz: Kaydettiğin kelimeleri tek kaydırmayla yönet, aralıklı tekrar kartları veya 4 şıklı hızlı testlerle kalıcı hale getir.',
      '• Hesap Yok, Reklam Yok, Çevrimdışı Çalışır: İlerlemen yalnızca cihazında saklanır; uçak modunda dahi sesli hikâyeler, konuşma pratiği ve kelime testleri eksiksiz çalışır.',
    ].join('\n'),
    keywords: 'ingilizce,dil öğrenme,sesli hikaye,kelime ezber,konuşma pratiği,çeviri,quiz,ispanyolca,almanca',
    promotionalText: 'Çift dilli sesli hikâyeler, rehberli konuşma görevleri ve 2 dakikalık akıllı kelime testleriyle her gün zahmetsizce dil geliştir.',
    supportUrl: SUPPORT_URL,
    marketingUrl: SUPPORT_URL,
  },
  'en-US': {
    description: [
      'Liravo helps you acquire English, Spanish, German, and Japanese naturally in just 15 calm, ad-free minutes a day.',
      '',
      'Key Features:',
      '• Bilingual Audio Stories: Listen to timeless world stories with an upward-gliding teleprompter reader. Tap any word for instant meaning and one-tap saving.',
      '• Sentence Loop & Mini-Quiz: Repeat any tricky line for shadowing, adjust speaking tier (Beginner, Intermediate, Advanced), and test comprehension with a 3-question end-of-story quiz.',
      '• Import Your Own Text: Paste any article, story, or transcript and turn it into an instant bilingual audio session.',
      '• Guided Speaking Missions: Practice real-life dialogues across Cafe, Travel, Work, Airport, and News scenarios with instant natural phrasing feedback and pronunciation score.',
      '• Smart Vocabulary Vault & 2-Min Quiz: Manage words with tactile swipe-to-delete + Undo, spaced-repetition flashcards, and 4-option micro-quizzes.',
      '• Privacy First & Offline Ready: No account required, zero ads, zero tracking. Your progress stays on your device and works even in Airplane Mode.',
    ].join('\n'),
    keywords: 'language learning,bilingual stories,audiobook,vocabulary,speaking practice,flashcards,english,quiz',
    promotionalText: 'Master languages in 15 calm minutes a day with bilingual audio stories, guided speaking missions, and 2-minute vocabulary quizzes.',
    supportUrl: SUPPORT_URL,
    marketingUrl: SUPPORT_URL,
  },
};

const REVIEWER_NOTES = [
  'Thank you for reviewing Liravo! No account, sign-in, or subscription is required — the app is 100% free and works fully offline.',
  '',
  'Quick Verification Guide (works even in Airplane Mode):',
  '1. Home (Ana Sayfa): Tap the Spotlight Hero card ("Başla" / "Devam Et") to launch the bilingual audio story player, or tap the Daily Goal card to adjust target minutes (10-30 min) and CEFR level (A1-B2).',
  '2. Bilingual Audio Player (Dinle): Tap "Dinle" to hear native iOS AVSpeechSynthesizer narration with background audio support, switch modes (Çevirili / Parça Parça / Sadece Dil), tap any word in a sentence for instant translation + save, toggle sentence repeat, and take the 3-question end-of-story quiz ("Bölüm Testi").',
  '3. Explore & Custom Text Import (Keşfet): Browse bundled classic world stories or tap the "+" document button ("Metin Ekle") to paste any text and generate an instant bilingual reading session.',
  '4. Guided Speaking Practice (Konuş): Choose any of the 5 real-life missions (Haber, Kafe, Seyahat, İş, Havalimanı) and type or speak a response to receive instant natural phrasing feedback and a pronunciation score.',
  '5. Vocabulary & 2-Min Quiz (Kelimelerim): Swipe any word row left or right to delete (with instant Undo), add/edit words, or tap "Çalış" to practice spaced-repetition flashcards and 4-option multiple-choice quizzes.',
  '',
  'Originality & Privacy: Liravo is custom-built from scratch with original bundled public-domain bilingual stories, on-device spaced-repetition scheduling, native Swift AVSpeechSynthesizer bridge, zero tracking, and zero third-party ad SDKs.',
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

async function syncAppMetadataAndScreenshots(app) {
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

  // 2. Configure Primary (EDUCATION) & Secondary (BOOKS) Categories + AppInfo Localizations
  const appInfos = await asc('GET', `/apps/${appId}/appInfos`);
  const editableInfo =
    (appInfos.data || []).find((i) =>
      ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'DEVELOPER_REJECTED', 'REJECTED'].includes(
        i.attributes?.appStoreState
      )
    ) || appInfos.data?.[0];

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

    // 3. Age Rating Declaration (Apple 2026 complete 4+ schema — all NONE / false)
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
  }

  // 4. Find editable App Store Version (1.0.0)
  const versions = await asc('GET', `/apps/${appId}/appStoreVersions?filter[platform]=IOS`);
  const editableVer =
    (versions.data || []).find((v) =>
      ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED'].includes(v.attributes?.appStoreState)
    ) || versions.data?.[0];

  if (!editableVer) {
    throw new Error('No editable App Store Version found.');
  }
  const versionId = editableVer.id;
  console.log(`[ASC] Editable version: ${versionId} (${editableVer.attributes.versionString}, state=${editableVer.attributes.appStoreState})`);

  await asc('PATCH', `/appStoreVersions/${versionId}`, {
    data: {
      type: 'appStoreVersions',
      id: versionId,
      attributes: {
        versionString: '1.0.0',
        copyright: '© 2026 Taha Fırat',
        releaseType: 'AFTER_APPROVAL',
      },
    },
  });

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
      if ((existingShots.data || []).length >= 5) {
        console.log(`[ASC] Skipping ${locale}/${s.displayType} (already has ${existingShots.data.length} screenshots)`);
        continue;
      }
      // Clear partial screenshots before uploading fresh clean set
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

async function attachBuildAndSubmit(app, versionId) {
  const appId = app.id;
  console.log('[ASC] Waiting for VALID iOS build...');
  let validBuild = null;
  for (let i = 0; i < 40; i++) {
    const builds = await asc('GET', `/builds?filter[app]=${appId}&sort=-uploadedDate&limit=5`);
    const latest = (builds.data || [])[0];
    if (latest) {
      console.log(
        `[ASC] Latest build: ${latest.id} v${latest.attributes.version} state=${latest.attributes.processingState}`
      );
      if (latest.attributes.processingState === 'VALID') {
        validBuild = latest;
        break;
      }
      if (latest.attributes.processingState === 'INVALID') {
        throw new Error(`Build ${latest.id} marked INVALID by Apple.`);
      }
    } else {
      console.log('[ASC] No build visible yet, retrying in 15s...');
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
  const args = new Set(process.argv.slice(2));
  await ensureBundleId();
  if (args.has('--register-bundle-only')) return;

  const app = await findApp();
  if (!app) {
    console.error(`[ASC] App record for ${BUNDLE_ID} does not exist yet. Create it once in App Store Connect UI.`);
    process.exit(2);
  }

  let versionId = null;
  if (args.has('--sync-metadata') || args.has('--attach-and-submit')) {
    versionId = await syncAppMetadataAndScreenshots(app);
  }
  if (args.has('--attach-and-submit') && versionId) {
    await attachBuildAndSubmit(app, versionId);
  }
}

main().catch((err) => {
  console.error('[ASC ERROR]', err.message);
  process.exit(1);
});
