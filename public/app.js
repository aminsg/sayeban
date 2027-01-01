(() => {
  'use strict';

  const I18N = window.SayebanI18n;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const t = (k) => I18N.t(k);
  const fmtNum = (n) => I18N.fmtNum(n);

  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const ICONS = {
    dashboard: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>',
    server: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg>',
    rss: '<svg viewBox="0 0 24 24"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/></svg>',
    route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h5a4 4 0 0 0 4-4V7"/></svg>',
    zap: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
    connections: '<svg viewBox="0 0 24 24"><path d="M3 12h4l2.5-7 5 14 2.5-7h4"/></svg>',
    extensions: '<svg viewBox="0 0 24 24"><path d="M12 2 4 6v6c0 5 3.4 9.2 8 10 4.6-.8 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/></svg>',
    sliders: '<svg viewBox="0 0 24 24"><path d="M4 6h8M17 6h3M4 12h2M11 12h9M4 18h10M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    power: '<svg viewBox="0 0 24 24"><path d="M12 3v9"/><path d="M6.6 6.6a8 8 0 1 0 10.8 0"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    qr: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 19h2M19 14h2"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4.5 6v6c0 4.4 3 8 7.5 9.5 4.5-1.5 7.5-5.1 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/></svg>',
    globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9S14.5 18.3 12 21c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/></svg>',
    lan: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/></svg>',
    activity: '<svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/></svg>',
  };

  const COUNTRY_ALIASES = {
    // Major VPN/VPS locations & Persian + English names + cities
    iran: 'ir', ir: 'ir', پرشیا: 'ir', ایران: 'ir', tehran: 'ir', shiraz: 'ir', isfahan: 'ir', tabriz: 'ir', mashhad: 'ir',
    germany: 'de', de: 'de', آلمان: 'de', deutschland: 'de', frankfurt: 'de', falkenstein: 'de', nuremberg: 'de', munich: 'de', berlin: 'de', hetzner: 'de',
    france: 'fr', fr: 'fr', فرانسه: 'fr', paris: 'fr', marseille: 'fr', strasbourg: 'fr', roubaix: 'fr', gravelines: 'fr',
    netherlands: 'nl', nl: 'nl', holland: 'nl', هلند: 'nl', amsterdam: 'nl', rotterdam: 'nl', naaldwijk: 'nl',
    unitedstates: 'us', usa: 'us', us: 'us', america: 'us', آمریکا: 'us', امریکا: 'us', ایالاتمتحده: 'us',
    ashburn: 'us', newyork: 'us', nyc: 'us', losangeles: 'us', miami: 'us', dallas: 'us', chicago: 'us', seattle: 'us', sanjose: 'us', santa: 'us', atlanta: 'us', phoenix: 'us', virginia: 'us', siliconvalley: 'us', buffalo: 'us',
    unitedkingdom: 'gb', britain: 'gb', england: 'gb', uk: 'gb', gb: 'gb', انگلیس: 'gb', بریتانیا: 'gb', لندن: 'gb', london: 'gb', manchester: 'gb', coventry: 'gb',
    canada: 'ca', ca: 'ca', کانادا: 'ca', toronto: 'ca', montreal: 'ca', beauharnois: 'ca', vancouver: 'ca',
    turkey: 'tr', turkiye: 'tr', tr: 'tr', ترکیه: 'tr', istanbul: 'tr', ankara: 'tr', izmir: 'tr', استانبول: 'tr',
    russia: 'ru', ru: 'ru', روسیه: 'ru', moscow: 'ru', petersburg: 'ru', مسکو: 'ru',
    japan: 'jp', jp: 'jp', ژاپن: 'jp', tokyo: 'jp', osaka: 'jp', توکیو: 'jp',
    singapore: 'sg', sg: 'sg', سنگاپور: 'sg',
    hongkong: 'hk', hk: 'hk', هنگکنگ: 'hk',
    uae: 'ae', emirates: 'ae', ae: 'ae', امارات: 'ae', دبی: 'ae', dubai: 'ae', fujairah: 'ae', abudhabi: 'ae',
    switzerland: 'ch', ch: 'ch', سوئیس: 'ch', سوییس: 'ch', zurich: 'ch', geneva: 'ch', bern: 'ch',
    sweden: 'se', se: 'se', سوئد: 'se', stockholm: 'se', malmo: 'se',
    finland: 'fi', fi: 'fi', فنلاند: 'fi', helsinki: 'fi', tuusula: 'fi',
    poland: 'pl', pl: 'pl', لهستان: 'pl', warsaw: 'pl', krakow: 'pl', gdansk: 'pl',
    austria: 'at', اتریش: 'at', vienna: 'at',
    italy: 'it', ایتالیا: 'it', milan: 'it', rome: 'it', palermo: 'it',
    spain: 'es', اسپانیا: 'es', madrid: 'es', barcelona: 'es',
    ukraine: 'ua', اوکراین: 'ua', kyiv: 'ua', kiev: 'ua', kharkiv: 'ua',
    romania: 'ro', رومانی: 'ro', bucharest: 'ro',
    bulgaria: 'bg', بلغارستان: 'bg', sofia: 'bg',
    czech: 'cz', czechia: 'cz', چک: 'cz', prague: 'cz',
    norway: 'no', نروژ: 'no', oslo: 'no', sandefjord: 'no',
    denmark: 'dk', دانمارک: 'dk', copenhagen: 'dk',
    belgium: 'be', بلژیک: 'be', brussels: 'be',
    ireland: 'ie', ایرلند: 'ie', dublin: 'ie',
    portugal: 'pt', پرتغال: 'pt', lisbon: 'pt',
    greece: 'gr', یونان: 'gr', athens: 'gr',
    brazil: 'br', برزیل: 'br', saopaulo: 'br',
    india: 'in', هند: 'in', هندوستان: 'in', mumbai: 'in', bangalore: 'in', delhi: 'in', chennai: 'in', hyderabad: 'in',
    korea: 'kr', southkorea: 'kr', کره: 'kr', کرهجنوبی: 'kr', seoul: 'kr',
    taiwan: 'tw', تایوان: 'tw', taipei: 'tw',
    australia: 'au', استرالیا: 'au', sydney: 'au', melbourne: 'au', perth: 'au',
    armenia: 'am', ارمنستان: 'am', yerevan: 'am',
    georgia: 'ge', گرجستان: 'ge', tbilisi: 'ge',
    kazakhstan: 'kz', قزاقستان: 'kz', almaty: 'kz', astana: 'kz',
    azerbaijan: 'az', آذربایجان: 'az', baku: 'az',
    uzbekistan: 'uz', ازبکستان: 'uz', tashkent: 'uz',
    latvia: 'lv', لتونی: 'lv', riga: 'lv',
    estonia: 'ee', استونی: 'ee', tallinn: 'ee',
    lithuania: 'lt', لیتوانی: 'lt', vilnius: 'lt', siauliai: 'lt',
    moldova: 'md', مولداوی: 'md', chisinau: 'md',
    luxembourg: 'lu', لوکزامبورگ: 'lu',
    iceland: 'is', ایسلند: 'is', reykjavik: 'is',
    hungary: 'hu', مجارستان: 'hu', budapest: 'hu',
    serbia: 'rs', صربستان: 'rs', belgrade: 'rs',
    croatia: 'hr', کرواسی: 'hr', zagreb: 'hr',
    cyprus: 'cy', قبرس: 'cy', nicosia: 'cy', limassol: 'cy',
    malaysia: 'my', مالزی: 'my', kualalumpur: 'my',
    thailand: 'th', تایلند: 'th', bangkok: 'th',
    indonesia: 'id', اندونزی: 'id', jakarta: 'id',
    vietnam: 'vn', ویتنام: 'vn', hanoi: 'vn', hochiminh: 'vn',
    philippines: 'ph', فیلیپین: 'ph', manila: 'ph',
    mexico: 'mx', مکزیک: 'mx',
    southafrica: 'za', آفریقایجنوبی: 'za', johannesburg: 'za', capetown: 'za',
    iraq: 'iq', عراق: 'iq', baghdad: 'iq', erbil: 'iq',
    qatar: 'qa', قطر: 'qa', doha: 'qa',
    oman: 'om', عمان: 'om', muscat: 'om',
    kuwait: 'kw', کویت: 'kw',
    saudi: 'sa', saudiarabia: 'sa', عربستان: 'sa', riyadh: 'sa', jeddah: 'sa',
    egypt: 'eg', مصر: 'eg', cairo: 'eg',
    newzealand: 'nz', نیوزیلند: 'nz', auckland: 'nz',
    china: 'cn', چین: 'cn', beijing: 'cn', shanghai: 'cn', shenzhen: 'cn',
    israel: 'il', telaviv: 'il',
    pakistan: 'pk', پاکستان: 'pk', karachi: 'pk', lahore: 'pk',
    afghanistan: 'af', افغانستان: 'af', kabul: 'af',
    bahrain: 'bh', بحرین: 'bh',
    jordan: 'jo', اردن: 'jo',
    lebanon: 'lb', لبنان: 'lb',
    yemen: 'ye', یمن: 'ye',
    syria: 'sy', سوریه: 'sy',
    tunisia: 'tn', تونس: 'tn',
    morocco: 'ma', مراکش: 'ma',
    algeria: 'dz', الجزایر: 'dz',
    nigeria: 'ng', نیجریه: 'ng', lagos: 'ng',
    kenya: 'ke', کنیا: 'ke', nairobi: 'ke',
    argentina: 'ar', آرژانتین: 'ar', buenosaires: 'ar',
    chile: 'cl', شیلی: 'cl', santiago: 'cl',
    colombia: 'co', کلمبیا: 'co', bogota: 'co',
    peru: 'pe', پرو: 'pe', lima: 'pe',
    slovakia: 'sk', اسلواکی: 'sk', bratislava: 'sk',
    slovenia: 'si', اسلوونی: 'si', ljubljana: 'si',
    belarus: 'by', بلاروس: 'by', minsk: 'by',
    albania: 'al', آلبانی: 'al', tirana: 'al',
    bosnia: 'ba', بوسنی: 'ba', sarajevo: 'ba',
    macedonia: 'mk', مقدونیه: 'mk', skopje: 'mk',
    malta: 'mt', مالت: 'mt',
    tajikistan: 'tj', تاجیکستان: 'tj',
    turkmenistan: 'tm', ترکمنستان: 'tm',
    kyrgyzstan: 'kg', قرقیزستان: 'kg',
    bangladesh: 'bd', بنگلادش: 'bd', dhaka: 'bd',
    srilanka: 'lk', سریلانکا: 'lk', colombo: 'lk',
    nepal: 'np', نپال: 'np',
    cambodia: 'kh', کامبوج: 'kh',
    myanmar: 'mm', میانمار: 'mm',
    laos: 'la', لائوس: 'la',
    macau: 'mo', ماکائو: 'mo',
    mongolia: 'mn', مغولستان: 'mn',
    panama: 'pa', پاناما: 'pa',
    costarica: 'cr', کاستاریکا: 'cr',
    ecuador: 'ec', اکوادور: 'ec',
    uruguay: 'uy', اروگوئه: 'uy',
    venezuela: 've', ونزوئلا: 've',
    cuba: 'cu', کوبا: 'cu',
    jamaica: 'jm', جامائیکا: 'jm',
    europe: 'eu', اروپا: 'eu',
  };

  const VALID_ISO_CODES = new Set([
    'ad','ae','af','ag','ai','al','am','ao','aq','ar','as','at','au','aw','ax','az',
    'ba','bb','bd','be','bf','bg','bh','bi','bj','bl','bm','bn','bo','bq','br','bs','bt','bv','bw','by','bz',
    'ca','cc','cd','cf','cg','ch','ci','ck','cl','cm','cn','co','cr','cu','cv','cw','cx','cy','cz',
    'de','dj','dk','dm','do','dz','ec','ee','eg','eh','er','es','et','eu',
    'fi','fj','fk','fm','fo','fr','ga','gb','gd','ge','gf','gg','gh','gi','gl','gm','gn','gp','gq','gr','gs','gt','gu','gw','gy',
    'hk','hm','hn','hr','ht','hu','id','ie','il','im','in','io','iq','ir','is','it',
    'je','jm','jo','jp','ke','kg','kh','ki','km','kn','kp','kr','kw','ky','kz',
    'la','lb','lc','li','lk','lr','ls','lt','lu','lv','ly',
    'ma','mc','md','me','mf','mg','mh','mk','ml','mm','mn','mo','mp','mq','mr','ms','mt','mu','mv','mw','mx','my','mz',
    'na','nc','ne','nf','ng','ni','nl','no','np','nr','nu','nz','om',
    'pa','pe','pf','pg','ph','pk','pl','pm','pn','pr','ps','pt','pw','py','qa',
    're','ro','rs','ru','rw','sa','sb','sc','sd','se','sg','sh','si','sj','sk','sl','sm','sn','so','sr','ss','st','sv','sx','sy','sz',
    'tc','td','tf','tg','th','tj','tk','tl','tm','tn','to','tr','tt','tv','tw','tz',
    'ua','ug','um','us','uy','uz','va','vc','ve','vg','vi','vn','vu','wf','ws','xk','ye','yt','za','zm','zw',
  ]);
  const AMBIGUOUS_ISO = new Set(['WS', 'IO', 'AI', 'TV', 'ID', 'HD', 'OP', 'IN', 'IS', 'IT', 'ME', 'MY', 'NO', 'SO', 'TO', 'AM', 'BY', 'DO', 'AT']);

  function countryCodeOfNode(node) {
    if (!node) return '';
    const rawName = String(node.name || '');
    const rawHost = String(node.host || '');
    const rawCombined = `${rawName} ${rawHost}`;

    // 1) Unicode regional-indicator flag emojis (🇺🇸 - 🇿🇼)
    const cp = Array.from(rawCombined);
    for (let i = 0; i < cp.length - 1; i++) {
      const a = cp[i].codePointAt(0);
      const b = cp[i + 1].codePointAt(0);
      if (a >= 0x1F1E6 && a <= 0x1F1FF && b >= 0x1F1E6 && b <= 0x1F1FF) {
        const iso = String.fromCharCode(65 + (a - 0x1F1E6), 65 + (b - 0x1F1E6)).toLowerCase();
        if (VALID_ISO_CODES.has(iso)) return iso === 'uk' ? 'gb' : iso;
      }
    }

    // 2) Country / city / Persian name matching
    const compactHay = rawCombined.toLowerCase().replace(/[\u200c\s_.-]+/g, ' ');
    const denseHay = compactHay.replace(/\s+/g, '');
    for (const [k, v] of Object.entries(COUNTRY_ALIASES)) {
      if (k.length <= 2 && /^[a-z]+$/.test(k)) continue;
      if (/^[\u0600-\u06FF]+$/.test(k)) {
        if (compactHay.includes(k) || denseHay.includes(k)) return v;
      } else {
        const re = new RegExp(`(^|[^a-z])${k}([^a-z]|$)`, 'i');
        if (re.test(compactHay) || denseHay.includes(k)) return v;
      }
    }

    // 3) Bracketed ISO code [DE], (US), |GB|, 【NL】
    const brMatches = rawName.match(/[\[\(\|【]([A-Z]{2})[\]\)\|】]/g) || [];
    for (const m of brMatches) {
      const code = m.slice(1, 3).toLowerCase();
      if (code === 'uk') return 'gb';
      if (VALID_ISO_CODES.has(code)) return code;
    }

    // 4) Delimited uppercase ISO token (DE-01, FR_1, US Server) excluding ambiguous common words
    const tokRe = /(?:^|[\s\-_|./])([A-Z]{2})(?=[\s\-_|./\d]|$)/g;
    let m;
    while ((m = tokRe.exec(rawName)) !== null) {
      const upper = m[1];
      if (upper === 'UK') return 'gb';
      if (AMBIGUOUS_ISO.has(upper)) continue;
      const lower = upper.toLowerCase();
      if (VALID_ISO_CODES.has(lower)) return lower;
    }

    // 5) Host ccTLD fallback (server.example.de)
    const tldMatch = rawHost.trim().match(/\.([a-z]{2})$/i);
    if (tldMatch) {
      const tld = tldMatch[1].toLowerCase();
      if (tld === 'uk') return 'gb';
      if (VALID_ISO_CODES.has(tld) && !AMBIGUOUS_ISO.has(tld.toUpperCase())) return tld;
    }

    return '';
  }

  function defaultFlagBadge(size = 18) {
    const h = Math.max(13, Math.round(size * 0.72));
    return `<span class="flag-default-badge" style="width:${size}px;height:${h}px" aria-label="Global"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.5 12h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></span>`;
  }

  function flagImg(code, size = 18) {
    if (!code) return defaultFlagBadge(size);
    const cc = String(code).toLowerCase();
    if (cc === 'xx' || !VALID_ISO_CODES.has(cc)) {
      return defaultFlagBadge(size);
    }
    const h = Math.max(13, Math.round(size * 0.72));
    return `<img src="flags/${cc}.svg" alt="${cc}" width="${size}" height="${h}" class="flag-img-badge" data-fallback-size="${size}" onerror="this.onerror=null;this.replaceWith(Object.assign(document.createElement('span'),{className:'flag-default-badge',style:'width:${size}px;height:${h}px',innerHTML:'<svg viewBox=&quot;0 0 24 24&quot; aria-hidden=&quot;true&quot;><circle cx=&quot;12&quot; cy=&quot;12&quot; r=&quot;9&quot;/><path d=&quot;M3.5 12h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18&quot;/></svg>'}))">`;
  }

  const THEME_PRESETS = [
    { id: 'midnight-teal', labelKey: 'settings.presetMidnightTeal', labelFa: 'نیمه‌شب فیروزه‌ای', labelEn: 'Midnight Teal', bg: '#050810', side: '#0b1220', card: '#11192b', accent: '#2dd4bf', light: false, surface: 'glass', density: 'normal', bgFx: 'subtle', sidebar: 'dock', radius: 'balanced', tagFa: 'شیشه‌ای مدرن', tagEn: 'Modern Glass' },
    { id: 'obsidian-violet', labelKey: 'settings.presetObsidianViolet', labelFa: 'ابسیدین بنفش', labelEn: 'Obsidian Violet', bg: '#070511', side: '#110d22', card: '#1b1433', accent: '#a78bfa', light: false, surface: 'glass', density: 'normal', bgFx: 'aurora', sidebar: 'floating', radius: 'balanced', tagFa: 'نئون و شفق', tagEn: 'Aurora Neon' },
    { id: 'emerald-cyber', labelKey: 'settings.presetEmeraldCyber', labelFa: 'سایبر زمردی', labelEn: 'Emerald Cyber', bg: '#030b08', side: '#061811', card: '#0b241a', accent: '#10b981', light: false, surface: 'bordered', density: 'compact', bgFx: 'grid', sidebar: 'dock', radius: 'sharp', tagFa: 'شبکه ترمینال', tagEn: 'Cyber Grid' },
    { id: 'amber-carbon', labelKey: 'settings.presetAmberCarbon', labelFa: 'کربن کهربایی', labelEn: 'Amber Carbon', bg: '#0d0a07', side: '#17120d', card: '#221a12', accent: '#f59e0b', light: false, surface: 'solid', density: 'normal', bgFx: 'subtle', sidebar: 'dock', radius: 'sharp', tagFa: 'بافت کربن', tagEn: 'Carbon Weave' },
    { id: 'daylight-crisp', labelKey: 'settings.presetDaylightCrisp', labelFa: 'روز شفاف', labelEn: 'Daylight Crisp', bg: '#f1f5f9', side: '#ffffff', card: '#ffffff', accent: '#0d9488', light: true, surface: 'solid', density: 'normal', bgFx: 'subtle', sidebar: 'dock', radius: 'balanced', tagFa: 'روشن و شفاف', tagEn: 'Crisp Light' },
    { id: 'aero-glass', labelKey: 'settings.presetAeroGlass', labelFa: 'آئرو گلس', labelEn: 'Aero Glass', bg: '#071324', side: 'rgba(15,28,52,0.75)', card: 'rgba(255,255,255,0.14)', accent: '#38bdf8', light: false, surface: 'glass', density: 'spacious', bgFx: 'aurora', sidebar: 'floating', radius: 'soft', tagFa: 'شیشه شناور', tagEn: 'Frosted Float' },
    { id: 'paper-editorial', labelKey: 'settings.presetPaperEditorial', labelFa: 'کاغذ چاپی', labelEn: 'Paper Editorial', bg: '#f5f1e8', side: '#eee8da', card: '#fcfaf5', accent: '#b45309', light: true, surface: 'flat', density: 'spacious', bgFx: 'none', sidebar: 'minimal', radius: 'sharp', tagFa: 'تخت چاپی', tagEn: 'Flat Print' },
    { id: 'bento-brutal', labelKey: 'settings.presetBentoBrutal', labelFa: 'بنتو بروتال', labelEn: 'Bento Brutal', bg: '#fffdf5', side: '#fde047', card: '#ffffff', accent: '#2563eb', light: true, surface: 'bordered', density: 'normal', bgFx: 'grid', sidebar: 'dock', radius: 'sharp', tagFa: 'سایه سخت و جسور', tagEn: 'Hard Shadow' },
    { id: 'hud-command', labelKey: 'settings.presetHudCommand', labelFa: 'فرماندهی HUD', labelEn: 'HUD Command', bg: '#04090f', side: '#050d17', card: '#081829', accent: '#22d3ee', light: false, surface: 'bordered', density: 'compact', bgFx: 'grid', sidebar: 'minimal', radius: 'sharp', tagFa: 'اسکن‌لاین تاکتیکی', tagEn: 'Tactical HUD' },
    { id: 'nordic-soft', labelKey: 'settings.presetNordicSoft', labelFa: 'نوردیک آرام', labelEn: 'Nordic Soft', bg: '#1e2430', side: '#232a36', card: '#2e3646', accent: '#88c0d0', light: false, surface: 'solid', density: 'spacious', bgFx: 'aurora', sidebar: 'floating', radius: 'soft', tagFa: 'آرام و اسکاندیناوی', tagEn: 'Calm Studio' },
    { id: 'synthwave-grid', labelFa: 'سینث‌ویو نئون', labelEn: 'Synthwave Grid', bg: '#120624', side: '#15072b', card: '#2d1152', accent: '#ff2a9d', light: false, surface: 'glass', density: 'normal', bgFx: 'grid', sidebar: 'floating', radius: 'balanced', tagFa: 'افق رترو نئون', tagEn: 'Retro Neon Horizon' },
    { id: 'matrix-mono', labelFa: 'ماتریکس ترمینال', labelEn: 'Matrix Mono', bg: '#020804', side: '#030b05', card: '#0a1c0f', accent: '#00ff66', light: false, surface: 'bordered', density: 'compact', bgFx: 'none', sidebar: 'minimal', radius: 'sharp', tagFa: 'مانیتور فسفری CRT', tagEn: 'CRT Phosphor Terminal' },
    { id: 'swiss-bauhaus', labelFa: 'سوئیس باوهاوس', labelEn: 'Swiss Bauhaus', bg: '#f4f1e8', side: '#111111', card: '#fffdf7', accent: '#dc2626', light: true, surface: 'bordered', density: 'normal', bgFx: 'none', sidebar: 'dock', radius: 'sharp', tagFa: 'گرافیک سوئیسی سخت', tagEn: 'Bold Graphic Ink' },
    { id: 'royal-obsidian', labelFa: 'سلطنتی طلایی', labelEn: 'Royal Obsidian', bg: '#080706', side: '#0d0b09', card: '#1c1813', accent: '#d4af37', light: false, surface: 'solid', density: 'spacious', bgFx: 'subtle', sidebar: 'floating', radius: 'balanced', tagFa: 'مشکی مات و طلا', tagEn: 'Matte Black & Gold' },
    { id: 'oceanic-depth', labelFa: 'اعماق اقیانوس', labelEn: 'Oceanic Depth', bg: '#03131d', side: '#04151f', card: '#0b2e42', accent: '#22d3ee', light: false, surface: 'glass', density: 'spacious', bgFx: 'aurora', sidebar: 'floating', radius: 'soft', tagFa: 'شفق زیرآبی عمیق', tagEn: 'Bioluminescent Abyss' },
    { id: 'solarized-warm', labelFa: 'سولارایزد گرم', labelEn: 'Solarized Warm', bg: '#fdf6e3', side: '#e7e0c9', card: '#eee8d5', accent: '#b58900', light: true, surface: 'flat', density: 'normal', bgFx: 'none', sidebar: 'dock', radius: 'balanced', tagFa: 'پوست‌نوشته کلاسیک', tagEn: 'Warm Parchment' },
    { id: 'sakura-mist', labelFa: 'ساکورا پاستلی', labelEn: 'Sakura Mist', bg: '#fff5f8', side: '#fff1f7', card: '#ffffff', accent: '#db2777', light: true, surface: 'glass', density: 'spacious', bgFx: 'aurora', sidebar: 'floating', radius: 'soft', tagFa: 'شکوفه ژاپنی نرم', tagEn: 'Soft Blossom Pastel' },
    { id: 'blueprint-cad', labelFa: 'بلوپرینت معماری', labelEn: 'Blueprint CAD', bg: '#0c3b73', side: '#092c56', card: '#0e417e', accent: '#fde047', light: false, surface: 'bordered', density: 'compact', bgFx: 'grid', sidebar: 'minimal', radius: 'sharp', tagFa: 'نقشه فنی خط‌چین', tagEn: 'Drafting Sheet' },
    { id: 'clay-neumorph', labelFa: 'کِلی نیومورف', labelEn: 'Clay Neumorph', bg: '#e2e8f0', side: '#dfe6ef', card: '#e6ecf3', accent: '#4f46e5', light: true, surface: 'solid', density: 'spacious', bgFx: 'none', sidebar: 'floating', radius: 'soft', tagFa: 'برجسته سه‌بعدی نرم', tagEn: 'Soft 3D Pillowed' },
    { id: 'stealth-oled', labelFa: 'مخفی OLED', labelEn: 'Stealth OLED', bg: '#000000', side: '#000000', card: '#0f0f0f', accent: '#e5e5e5', light: false, surface: 'flat', density: 'compact', bgFx: 'none', sidebar: 'minimal', radius: 'balanced', tagFa: 'سیاه مطلق کم‌مصرف', tagEn: 'Pure Pitch Black' },
    { id: 'crimson-ops', labelFa: 'عملیات زرشکی', labelEn: 'Crimson Ops', bg: '#100407', side: '#14060a', card: '#220b10', accent: '#f43f5e', light: false, surface: 'bordered', density: 'compact', bgFx: 'grid', sidebar: 'dock', radius: 'sharp', tagFa: 'تاکتیکی قرمز تیره', tagEn: 'Tactical Crimson' },
    { id: 'aurora-jade', labelFa: 'شفق یشمی', labelEn: 'Aurora Jade', bg: '#03110d', side: '#051812', card: '#0b2921', accent: '#34d399', light: false, surface: 'glass', density: 'spacious', bgFx: 'aurora', sidebar: 'floating', radius: 'soft', tagFa: 'سبز یشمی درخشان', tagEn: 'Lush Emerald Glow' },
    { id: 'desert-mirage', labelFa: 'سراب کویر', labelEn: 'Desert Mirage', bg: '#120905', side: '#180c07', card: '#2c170d', accent: '#f97316', light: false, surface: 'solid', density: 'normal', bgFx: 'subtle', sidebar: 'dock', radius: 'balanced', tagFa: 'مسی و کهربایی گرم', tagEn: 'Warm Terracotta' },
    { id: 'arctic-frost', labelFa: 'یخچال قطبی', labelEn: 'Arctic Frost', bg: '#eef6ff', side: '#f8fbff', card: '#ffffff', accent: '#0284c7', light: true, surface: 'glass', density: 'normal', bgFx: 'subtle', sidebar: 'floating', radius: 'soft', tagFa: 'روشن یخی شفاف', tagEn: 'Crisp Ice Light' },
    { id: 'vapor-sunset', labelFa: 'غروب ویپور', labelEn: 'Vapor Sunset', bg: '#13081f', side: '#190b28', card: '#2b1342', accent: '#fb7185', light: false, surface: 'glass', density: 'normal', bgFx: 'aurora', sidebar: 'floating', radius: 'balanced', tagFa: 'بنفش و مرجانی', tagEn: 'Plum & Coral Dusk' },
    { id: 'graphite-pro', labelFa: 'گرافیت پرو', labelEn: 'Graphite Pro', bg: '#111317', side: '#15181e', card: '#1f232c', accent: '#60a5fa', light: false, surface: 'solid', density: 'normal', bgFx: 'none', sidebar: 'dock', radius: 'balanced', tagFa: 'استودیویی مات', tagEn: 'Matte Studio Slate' },
    { id: 'forest-sage', labelFa: 'جنگل مریم‌گلی', labelEn: 'Forest Sage', bg: '#f2f7f3', side: '#e7f0e8', card: '#fbfdfb', accent: '#15803d', light: true, surface: 'flat', density: 'spacious', bgFx: 'none', sidebar: 'dock', radius: 'soft', tagFa: 'روشن گیاهی آرام', tagEn: 'Botanical Light' },
    { id: 'cobalt-neon', labelFa: 'کبالت نئون', labelEn: 'Cobalt Neon', bg: '#03091a', side: '#05102b', card: '#0d204f', accent: '#38bdf8', light: false, surface: 'bordered', density: 'compact', bgFx: 'grid', sidebar: 'floating', radius: 'sharp', tagFa: 'آبی الکتریک پرانرژی', tagEn: 'Electric Cobalt' },
  ];

  function themeLabel(pr) {
    if (!pr) return '';
    const lang = I18N.getLang();
    if (pr.labelKey) {
      const v = t(pr.labelKey);
      if (v && v !== pr.labelKey) return v;
    }
    return lang === 'en' ? (pr.labelEn || pr.name || pr.id) : (pr.labelFa || pr.name || pr.id);
  }

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return `rgba(45, 212, 191, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function getSavedThemePrefs() {
    try {
      const raw = localStorage.getItem('sayeban_theme_prefs');
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  }

  function findCustomTheme(presetId) {
    if (!String(presetId || '').startsWith('custom:')) return null;
    const cid = String(presetId).slice(7);
    const list = (state && state.S && state.S.settings && state.S.settings.customThemes) || [];
    return list.find((t) => t.id === cid) || null;
  }

  function normalizeThemePrefs(input) {
    const p = input || {};
    const ct = findCustomTheme(p.preset);
    const basePresetId = ct ? (ct.basePreset || 'midnight-teal') : p.preset;
    const presetObj = THEME_PRESETS.find((x) => x.id === basePresetId) || THEME_PRESETS[0];
    const radius = ['sharp', 'balanced', 'soft'].includes(p.radius) ? p.radius : (presetObj.radius || 'balanced');
    const fontScale = ['compact', 'normal', 'comfortable'].includes(p.fontScale) ? p.fontScale : 'normal';
    const surface = ['glass', 'solid', 'bordered', 'flat'].includes(p.surface) ? p.surface : (presetObj.surface || 'glass');
    const density = ['compact', 'normal', 'spacious'].includes(p.density) ? p.density : (presetObj.density || 'normal');
    const bgFx = ['subtle', 'grid', 'aurora', 'none'].includes(p.bgFx) ? p.bgFx : (presetObj.bgFx || 'subtle');
    const sidebar = ['dock', 'floating', 'minimal'].includes(p.sidebar) ? p.sidebar : (presetObj.sidebar || 'dock');
    const skin = ['classic', 'topbar', 'dock', 'compact', 'cyberdeck', 'aimp-rack'].includes(p.skin) ? p.skin : 'classic';
    const accent = /^#[0-9a-f]{6}$/i.test(String(p.accent || '')) ? p.accent : presetObj.accent;
    return { preset: ct ? `custom:${ct.id}` : presetObj.id, accent, radius, fontScale, surface, density, bgFx, sidebar, skin };
  }

  function applyThemePrefs(prefs, persistServer = false) {
    const norm = normalizeThemePrefs(prefs);
    const ct = findCustomTheme(norm.preset);
    const presetObj = THEME_PRESETS.find((x) => x.id === (ct ? ct.basePreset : norm.preset)) || THEME_PRESETS[0];
    const root = document.documentElement;
    root.setAttribute('data-theme', presetObj.id);
    root.setAttribute('data-radius', norm.radius);
    root.setAttribute('data-font-scale', norm.fontScale);
    root.setAttribute('data-surface', norm.surface);
    root.setAttribute('data-density', norm.density);
    root.setAttribute('data-bgfx', norm.bgFx);
    root.setAttribute('data-sidebar', norm.sidebar);
    root.setAttribute('data-skin', norm.skin || 'classic');
    root.style.setProperty('--teal', norm.accent);
    root.style.setProperty('--accent-soft', hexToRgba(norm.accent, presetObj.light ? 0.13 : 0.16));
    root.style.setProperty('--border-glow', hexToRgba(norm.accent, 0.48));
    const metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', presetObj.bg);
    const metaScheme = $('meta[name="color-scheme"]');
    if (metaScheme) metaScheme.setAttribute('content', presetObj.light ? 'light' : 'dark');
    if (!presetObj.light) {
      try { localStorage.setItem('sayeban_last_dark_theme', norm.preset); } catch {}
    }
    try { localStorage.setItem('sayeban_theme_prefs', JSON.stringify(norm)); } catch {}
    if (state.S && state.S.settings) state.S.settings.theme = norm;
    if (persistServer && state.S) {
      api('POST', '/api/settings', { settings: { theme: norm } }).catch(() => {});
    }
    return norm;
  }

  const CORE_FEATURE_SUPPORT = {
    'sing-box': { tun: true, fragment: true, recordFragment: true, mux: true, ech: true, warp: true, ipv6: true, dnsRules: true, reality: true },
    xray: { tun: false, fragment: true, recordFragment: false, mux: true, ech: false, warp: true, ipv6: true, dnsRules: true, reality: true },
    mihomo: { tun: true, fragment: false, recordFragment: false, mux: false, ech: false, warp: true, ipv6: true, dnsRules: true, reality: true },
    hysteria: { tun: false, fragment: false, recordFragment: false, mux: false, ech: false, warp: false, ipv6: true, dnsRules: false, reality: false },
    gost: { tun: false, fragment: false, recordFragment: false, mux: false, ech: false, warp: false, ipv6: true, dnsRules: false, reality: false },
  };
  function getCoreFeatureSupport(coreId) {
    return CORE_FEATURE_SUPPORT[coreId] || CORE_FEATURE_SUPPORT['sing-box'];
  }
  const CORE_DISPLAY_SHORT = {
    'sing-box': 'sing-box',
    xray: 'Xray',
    mihomo: 'Mihomo',
    hysteria: 'Hysteria2',
    gost: 'GoST',
  };

  let _jobPollTimer = null;
  let _lastJobSyncMs = 0;
  async function syncTestJobResults(forceRender = false) {
    const now = Date.now();
    if (!forceRender && now - _lastJobSyncMs < 750) return;
    _lastJobSyncMs = now;
    try {
      const res = await api('GET', '/api/test/status');
      if (res && res.results && state.S) {
        state.S.results = res.results;
      }
      if (res && res.job) {
        state.job = res.job;
      }
      if (state.view === 'configs') renderConfigs();
      else if (state.view === 'diagnostics') renderDiagnostics();
    } catch {}
  }
  function ensureJobPolling() {
    if (_jobPollTimer) return;
    _jobPollTimer = setInterval(async () => {
      if (!state.job || !state.job.running) {
        clearInterval(_jobPollTimer);
        _jobPollTimer = null;
        return;
      }
      await syncTestJobResults(true);
    }, 1500);
  }

  const state = {
    S: null,
    view: 'dashboard',
    extTab: 'free',
    diagTab: 'speed',
    settingsTab: 'themes',
    themeRotateTimer: null,
    sse: null,
    unlocked: false,
    logPaused: false,
    logLimit: 150,
    logGroupByApp: false,
    logs: { active: [], history: [] },
    filters: { search: '', app: '', status: '', route: '' },
    configFilter: { query: '', protocol: '', status: '', pinnedOnly: false, sort: 'pinned', subscription: 'all' },
    selectedNodes: new Set(),
    job: null,
    trafficHistory: Array.from({ length: 28 }, () => ({ down: 0, up: 0 })),
    dnsLeak: null,
    advPing: null,
    ipResult: null,
    warpScan: null,
    cdnScan: null,
    advisor: null,
    processes: null,
    showProcPicker: false,
    simResult: null,
    netCheck: null,
    dpiProbe: null,
    canaryHistory: null,
    p2pOffer: null,
    guestInfo: null,
    stegoOutput: null,
    ruleSetsStatus: null,
    elevatedStatus: null,
    toolsInfo: null,
    workerBundle: null,
    frontingResults: null,
    realityScan: null,
    friendPack: null,
    offlineDrop: null,
    mobileBundle: null,
    busy: { connect: false, coreSwitch: false, unblocker: false, dns: false, advPing: false, ip: false, warp: false, warpInWarp: false, warpScan: false, cdnScan: false, tor: false, ruleSets: false, sni: false, bench: false, dpi: false, stego: false, rotateIp: false, canary: false, chaff: false, p2p: false, adaptTls: false, magicFree: false, freeHarvest: false, freeProxy: false, freeHealth: false, fronting: false, reality: false, friendPack: false, offlineDrop: false, autopilot: false, race: false, telegramDrop: false, sidecarInstall: null },
  };

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b.toFixed(0)} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatSpeed(bps) {
    const b = Number(bps || 0);
    if (b < 1024) return `${b.toFixed(0)} B/s`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB/s`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB/s`;
  }

  function maskHost(host) {
    const lock = state.S && state.S.settings && state.S.settings.securityLock;
    if (!lock || !lock.maskSensitive) return String(host || '');
    const h = String(host || '');
    if (h.length <= 6) return '••••••';
    return `${h.slice(0, 3)}••••${h.slice(-3)}`;
  }

  function toast(msg, kind = 'info') {
    const wrap = $('#toasts');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = `toast ${kind === 'err' ? 'is-err' : kind === 'ok' ? 'is-ok' : ''}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  async function api(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (data.state) {
      state.S = data.state;
      syncChrome();
    }
    return data;
  }

  function copyText(text) {
    const s = String(text || '');
    if (!s) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(() => toast(t('common.copied'), 'ok')).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = s;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(t('common.copied'), 'ok'); } catch {}
      ta.remove();
    }
  }

  function applyCompactMode(on) {
    document.body.classList.toggle('compact-sidebar', Boolean(on));
    try { localStorage.setItem('sayeban_compact', on ? '1' : '0'); } catch {}
  }

  function applyLanguageImmediate(lang, persistServer = true) {
    const next = I18N.setLang(lang);
    document.title = `${t('brandName')} — ${t('brandSub')}`;
    syncChrome();
    renderActiveView();
    if (persistServer && state.S) {
      api('POST', '/api/settings', { settings: { language: next } }).catch(() => {});
    }
  }

  function syncChrome() {
    const S = state.S;
    const lang = I18N.getLang();

    if ($('#brand-name')) $('#brand-name').textContent = t('brandName');
    if ($('#brand-sub')) $('#brand-sub').textContent = t('brandSub');
    if ($('#brand-ver')) $('#brand-ver').textContent = `v${(S && S.app && S.app.version) || '3.6.0'}`;
    if ($('#top-search-label')) $('#top-search-label').textContent = lang === 'en' ? 'Search tools…' : 'جست‌وجوی ابزارها';
    if ($('#features-head')) $('#features-head').textContent = t('addedFeatures');
    if ($('#lbl-killswitch')) $('#lbl-killswitch').textContent = t('killSwitch');
    if ($('#lbl-gaming')) $('#lbl-gaming').textContent = t('gamingMode');
    if ($('#lbl-blackout')) $('#lbl-blackout').textContent = t('blackoutMode');
    if ($('#lbl-https-unlock')) $('#lbl-https-unlock').textContent = lang === 'en' ? 'HTTPS Unlock' : 'بازکردن ترافیک HTTPS';
    if ($('#compact-btn-label')) $('#compact-btn-label').textContent = t('compactMode');
    const tipBtn = $('#tooltip-mode-btn');
    if (tipBtn && window.SayebanTooltips) {
      const tm = window.SayebanTooltips.getMode();
      tipBtn.dataset.mode = tm;
      tipBtn.textContent = tm === 'off' ? '؟×' : (tm === 'medium' ? '؟•' : '؟');
    }
    const notifDot = $('#top-notif-dot');
    if (notifDot) {
      const nList = (S && S.settings && S.settings.notifications) || [];
      notifDot.hidden = nList.length === 0;
    }
    if ($('#lang-btn-fa')) $('#lang-btn-fa').classList.toggle('is-active', lang === 'fa');
    if ($('#lang-btn-en')) $('#lang-btn-en').classList.toggle('is-active', lang === 'en');

    const pageMeta = t(`pages.${state.view}`);
    if (Array.isArray(pageMeta)) {
      if ($('#page-title')) $('#page-title').textContent = pageMeta[0];
      if ($('#page-sub')) $('#page-sub').textContent = pageMeta[1];
    }

    const settings = (S && S.settings) || {};
    const ksOn = Boolean(settings.killSwitch);
    const gmOn = Boolean(settings.gamingMode);
    const boOn = Boolean(settings.blackoutMode);
    const huOn = Boolean(settings.httpsUnlock && settings.httpsUnlock.enabled);
    if ($('#sidebar-killswitch')) $('#sidebar-killswitch').classList.toggle('is-on', ksOn);
    if ($('#state-killswitch')) $('#state-killswitch').textContent = ksOn ? t('active') : t('inactive');
    if ($('#sidebar-gaming')) $('#sidebar-gaming').classList.toggle('is-on', gmOn);
    if ($('#state-gaming')) $('#state-gaming').textContent = gmOn ? t('active') : t('inactive');
    if ($('#sidebar-blackout')) $('#sidebar-blackout').classList.toggle('is-on', boOn);
    if ($('#state-blackout')) $('#state-blackout').textContent = boOn ? t('active') : t('inactive');
    if ($('#sidebar-https-unlock')) $('#sidebar-https-unlock').classList.toggle('is-on', huOn);
    if ($('#state-https-unlock')) $('#state-https-unlock').textContent = huOn ? t('active') : t('inactive');

    if ($('#theme-quick-btn')) $('#theme-quick-btn').title = t('themeQuickTitle');
    const eng = (S && S.engine) || {};
    const cs = (S && S.coreState) || null;
    const engStatus = eng.status || 'stopped';
    const switching = cs && cs.switching ? cs.switching : null;
    const isRestarting = Boolean(eng.restarting || state.busy.coreSwitch || switching);
    const up = cs ? cs.connectionState === 'connected' && !isRestarting : (engStatus === 'running' && !isRestarting);
    const busy = cs ? (cs.connectionState === 'connecting' || cs.connectionState === 'switching' || isRestarting) : (engStatus === 'starting' || isRestarting);
    const coreDisplayName = (id, ver) => {
      if (id === 'mihomo') return ver ? `Mihomo ${ver}` : 'Mihomo (Clash Meta)';
      if (id === 'xray') return ver ? `Xray ${ver}` : 'Xray-core';
      if (id === 'hysteria') return ver ? `Hysteria2 ${ver}` : 'Hysteria2 Core';
      if (id === 'gost') return ver ? `GoST ${ver}` : 'GoST v3';
      if (id === 'sing-box') return ver ? (String(ver).startsWith('sing-box') ? ver : `sing-box ${ver}`) : (eng.coreType === 'sing-box' && eng.engineVersion ? eng.engineVersion : 'sing-box');
      return id || 'sing-box';
    };

    const chip = $('#engine-chip');
    if (chip) {
      chip.classList.toggle('is-up', up);
      chip.classList.toggle('is-busy', busy);
    }
    const statusText = switching
      ? (lang === 'en' ? `Switching ${switching.from || ''} → ${switching.to || ''}` : `تغییر هسته: ${switching.from || ''} ← ${switching.to || ''}`)
      : (isRestarting ? t('restarting') : (up ? t('connected') : (busy ? t('connecting') : t('ready'))));
    if ($('#engine-chip-text')) {
      $('#engine-chip-text').textContent = statusText;
    }
    if ($('#sidebar-engine-ver')) {
      if (switching) {
        const msg = lang === 'en'
          ? `Switching from ${switching.from} to ${switching.to}...`
          : `در حال تغییر از ${switching.from} به ${switching.to}...`;
        $('#sidebar-engine-ver').innerHTML = `<bdi class="ltr">${esc(msg)}</bdi>`;
      } else {
        const shownCore = cs
          ? (cs.runningCore || cs.activeCore || cs.selectedCore || settings.coreType || 'sing-box')
          : ((up || busy) ? (eng.coreType || settings.coreType || 'sing-box') : (settings.coreType || eng.coreType || 'sing-box'));
        const verStr = cs && cs.coreVersion ? cs.coreVersion : '';
        const coreLabel = coreDisplayName(shownCore, verStr);
        const prefix = up
          ? (lang === 'en' ? 'Active engine:' : 'موتور فعال:')
          : (lang === 'en' ? 'Selected engine:' : 'موتور انتخاب‌شده:');
        const modeTag = (!up && cs && cs.coreSelectionMode === 'auto')
          ? (lang === 'en' ? ' (Auto)' : ' (خودکار)')
          : '';
        $('#sidebar-engine-ver').innerHTML = `${esc(prefix)} <bdi class="ltr">${esc(coreLabel)}</bdi>${esc(modeTag)}`;
      }
    }

    const topSt = $('#top-status');
    if (topSt) {
      topSt.classList.toggle('is-up', up);
      topSt.classList.toggle('is-busy', busy);
    }
    if ($('#top-status-text')) {
      $('#top-status-text').textContent = statusText;
    }

    const dnsBtn = $('#top-dns-btn');
    if (dnsBtn) {
      const leak = state.dnsLeak && state.dnsLeak.leakDetected;
      dnsBtn.classList.toggle('is-warn', Boolean(leak));
      dnsBtn.classList.toggle('is-safe', !leak);
      $('#top-dns-label').textContent = state.busy.dns
        ? t('topActions.dnsChecking')
        : (leak ? t('topActions.dnsLeak') : t('topActions.dnsSafe'));
    }
    if ($('#top-ping-label')) $('#top-ping-label').textContent = t('topActions.advPing');
    if ($('#top-ip-label')) $('#top-ip-label').textContent = t('topActions.testIp');
    const liveBtn = $('#top-live-btn');
    if (liveBtn) {
      liveBtn.classList.toggle('is-live', !state.logPaused);
      liveBtn.classList.toggle('is-paused', state.logPaused);
      $('#top-live-label').textContent = state.logPaused ? t('topActions.pausedMonitor') : t('topActions.liveMonitor');
    }

    // Dynamic contextual header actions per active view
    const headerRules = {
      dashboard: { dns: true, ping: true, ip: true, live: true, ctx: null },
      configs: {
        dns: false, ping: true, ip: true, live: false,
        ctx: { label: lang === 'en' ? 'Rescue Test' : 'تست همه‌جانبه', act: () => openRescueModalForSelected() },
      },
      subscriptions: {
        dns: false, ping: false, ip: false, live: false,
        ctx: { label: lang === 'en' ? 'Traffic Monitor' : 'پایشگر ترافیک', act: () => switchView('monitor') },
      },
      rules: {
        dns: true, ping: false, ip: false, live: false,
        ctx: { label: lang === 'en' ? 'Monitor Flows' : 'پایش درخواست‌ها', act: () => switchView('monitor') },
      },
      diagnostics: {
        dns: true, ping: true, ip: true, live: false,
        ctx: { label: lang === 'en' ? 'SlipNet DNS' : 'اسکنر DNS SlipNet', act: () => window.SayebanV34UI?.openSlipnetModal({ toast, onImported: () => renderConfigs() }) },
      },
      logs: {
        dns: false, ping: false, ip: false, live: true,
        ctx: { label: lang === 'en' ? 'PCAP Monitor' : 'پایشگر PCAP', act: () => switchView('monitor') },
      },
      monitor: {
        dns: false, ping: false, ip: false, live: true,
        ctx: { label: lang === 'en' ? 'Export PCAP' : 'خروجی PCAP', act: () => { const b = $('#monitor-root [data-mon-export="pcap"]'); if (b) b.click(); } },
      },
      binaries: {
        dns: false, ping: false, ip: false, live: false,
        ctx: { label: lang === 'en' ? 'Check Updates' : 'بررسی آپدیت‌ها', act: () => window.SayebanV34UI?.mountBinaries($('#binaries-root'), { toast, checkUpdates: true }) },
      },
      ace: {
        dns: true, ping: true, ip: false, live: false,
        ctx: { label: lang === 'en' ? 'Rescue Test' : 'تست همه‌جانبه', act: () => openRescueModalForSelected() },
      },
      extensions: {
        dns: false, ping: false, ip: true, live: false,
        ctx: { label: lang === 'en' ? 'SlipNet Suite' : 'ابزارهای SlipNet', act: () => window.SayebanV34UI?.openSlipnetModal({ toast, onImported: () => renderConfigs() }) },
      },
      settings: {
        dns: true, ping: false, ip: false, live: false,
        ctx: { label: lang === 'en' ? 'Binaries Hub' : 'مرکز باینری‌ها', act: () => switchView('binaries') },
      },
    };
    const hr = headerRules[state.view] || headerRules.dashboard;
    if ($('#top-dns-btn')) $('#top-dns-btn').hidden = !hr.dns;
    if ($('#top-ping-btn')) $('#top-ping-btn').hidden = !hr.ping;
    if ($('#top-ip-btn')) $('#top-ip-btn').hidden = !hr.ip;
    if ($('#top-live-btn')) $('#top-live-btn').hidden = !hr.live;
    const topActions = $('.top-actions');
    if (topActions) {
      let ctxBtn = $('#top-ctx-btn');
      if (!ctxBtn) {
        ctxBtn = document.createElement('button');
        ctxBtn.type = 'button';
        ctxBtn.id = 'top-ctx-btn';
        ctxBtn.className = 'action-chip v34-ctx-chip';
        const anchor = $('#top-notif-btn') || null;
        topActions.insertBefore(ctxBtn, anchor);
      }
      if (hr.ctx) {
        ctxBtn.hidden = false;
        ctxBtn.textContent = hr.ctx.label;
        ctxBtn.onclick = hr.ctx.act;
      } else {
        ctxBtn.hidden = true;
        ctxBtn.onclick = null;
      }
    }

    const lockEnabled = Boolean(settings.securityLock && settings.securityLock.enabled);
    if ($('#top-lock-btn')) $('#top-lock-btn').hidden = !lockEnabled;
    if ($('#lock-overlay')) $('#lock-overlay').hidden = !(lockEnabled && !state.unlocked);
    if ($('#lock-title')) $('#lock-title').textContent = t('brandName');
    if ($('#lock-sub')) $('#lock-sub').textContent = t('ext.pinPrompt');
    if ($('#lock-unlock-btn')) $('#lock-unlock-btn').textContent = t('ext.unlockBtn');

    if ($('#app-intel-title')) $('#app-intel-title').textContent = t('logs.appIntelTitle');
    if ($('#app-intel-sub')) $('#app-intel-sub').textContent = t('logs.appIntelSub');
    if ($('#log-search')) $('#log-search').placeholder = t('logs.searchPlaceholder');
    if ($('#log-group')) $('#log-group').textContent = state.logGroupByApp ? t('logs.ungroup') : t('logs.groupByApp');
    if ($('#log-pause')) $('#log-pause').textContent = state.logPaused ? t('logs.resumeLive') : t('logs.pauseLive');
    if ($('#log-export')) $('#log-export').textContent = t('logs.exportCsv');
    if ($('#log-clear')) $('#log-clear').textContent = t('logs.clear');
    if ($('#log-more')) $('#log-more').textContent = t('logs.showMore');
    if ($('#th-time')) $('#th-time').textContent = t('logs.thTime');
    if ($('#th-app')) $('#th-app').textContent = t('logs.thApp');
    if ($('#th-dest')) $('#th-dest').textContent = t('logs.thDest');
    if ($('#th-route')) $('#th-route').textContent = t('logs.thRoute');
    if ($('#th-rule')) $('#th-rule').textContent = t('logs.thRule');
    if ($('#th-vol')) $('#th-vol').textContent = t('logs.thVol');
    if ($('#th-dur')) $('#th-dur').textContent = t('logs.thDur');
    if ($('#th-status')) $('#th-status').textContent = t('logs.thStatus');

    const logStatus = $('#log-status');
    if (logStatus && logStatus.options.length >= 4) {
      logStatus.options[0].textContent = t('logs.allStatuses');
      logStatus.options[1].textContent = t('logs.statusActive');
      logStatus.options[2].textContent = t('logs.statusClosed');
      logStatus.options[3].textContent = t('logs.statusBlocked');
    }
    const logRoute = $('#log-route');
    if (logRoute && logRoute.options.length >= 4) {
      logRoute.options[0].textContent = t('logs.allRoutes');
      logRoute.options[1].textContent = t('logs.routeProxy');
      logRoute.options[2].textContent = t('logs.routeDirect');
      logRoute.options[3].textContent = t('logs.routeBlock');
    }

    if ($('#pwa-install-label')) $('#pwa-install-label').textContent = t('mob.installBtn');
    if ($('#offline-banner-text')) $('#offline-banner-text').textContent = t('mob.offlineBanner');

    renderNav();
  }

  function renderNav() {
    const nav = $('#nav');
    if (!nav) return;
    const S = state.S;
    const nodeCount = S ? (S.nodes || []).length : 0;
    const subs = S ? (S.subscriptions || []) : [];
    let subBadge = '';
    if (subs.length && subs[0].usage && subs[0].usage.total) {
      const u = subs[0].usage;
      const used = (u.upload || 0) + (u.download || 0);
      const pct = Math.max(0, Math.min(100, Math.round((used / u.total) * 100)));
      subBadge = `${pct}%`;
    }
    const isEn = I18N.getLang() === 'en';
    const isFreeTab = state.view === 'extensions' && ['free', 'configless', 'warp_tor', 'sidecars'].includes(state.extTab || 'free');
    const isToolsTab = state.view === 'extensions' && ['security', 'share', 'all'].includes(state.extTab);
    const groups = [
      {
        label: isEn ? 'Core' : 'اصلی',
        items: [
          { id: 'dashboard', icon: 'dashboard', label: t('nav.dashboard') },
          { id: 'configs', icon: 'server', label: t('nav.configs'), badge: nodeCount ? fmtNum(nodeCount) : '' },
          { id: 'subscriptions', icon: 'rss', label: t('nav.subscriptions'), badge: subBadge },
        ],
      },
      {
        label: isEn ? 'Free Access' : 'اتصال رایگان',
        items: [
          { id: 'free-hub', navView: 'extensions', extTab: 'free', active: state.view === 'extensions' && (state.extTab || 'free') === 'free', icon: 'zap', label: isEn ? 'Free Configs' : 'کانفیگ رایگان' },
          { id: 'configless-hub', navView: 'extensions', extTab: 'configless', active: state.view === 'extensions' && state.extTab === 'configless', icon: 'globe', label: isEn ? 'No-Config VPN' : 'VPN بدون کانفیگ' },
          { id: 'ace', icon: 'shield', label: isEn ? 'AutoPilot ACE' : 'هوشمند ACE' },
        ],
      },
      {
        label: isEn ? 'Network & Tools' : 'شبکه و ابزارها',
        items: [
          { id: 'rules', icon: 'route', label: t('nav.rules') },
          { id: 'diagnostics', icon: 'zap', label: t('nav.diagnostics') },
          { id: 'logs', icon: 'connections', label: t('nav.logs'), badge: state.logs.active.length ? fmtNum(state.logs.active.length) : '' },
          { id: 'monitor', icon: 'activity', label: t('nav.monitor') },
          { id: 'binaries', icon: 'download', label: t('nav.binaries') },
          { id: 'extensions', navView: 'extensions', extTab: 'warp_tor', active: isToolsTab || (isFreeTab && ['warp_tor', 'sidecars'].includes(state.extTab)), icon: 'extensions', label: isEn ? 'WARP, Tor & Extras' : 'وارپ، تور و ابزارها' },
          { id: 'settings', icon: 'sliders', label: t('nav.settings') },
        ],
      },
    ];
    nav.innerHTML = groups.map((g) => `
      <div class="nav-group-label">${esc(g.label)}</div>
      ${g.items.map((it) => {
        const active = it.active !== undefined ? it.active : state.view === it.id;
        return `
      <button type="button" class="nav-item ${active ? 'is-active' : ''}" data-nav="${it.navView || it.id}" ${it.extTab ? `data-nav-ext="${it.extTab}"` : ''}>
        ${ICONS[it.icon] || ''}
        <span class="nav-label">${esc(it.label)}</span>
        ${it.badge ? `<span class="nav-badge">${esc(it.badge)}</span>` : ''}
      </button>`;
      }).join('')}
    `).join('');
    $$('[data-nav]', nav).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.navExt) {
          state.extTab = btn.dataset.navExt;
        }
        switchView(btn.dataset.nav);
      });
    });

    const mobNav = $('#mobile-bottom-nav');
    if (mobNav) {
      const mobItems = [
        { id: 'dashboard', icon: 'dashboard', label: t('mob.navDash') },
        { id: 'configs', icon: 'server', label: t('mob.navConfigs') },
        { id: 'extensions', extTab: 'configless', icon: 'globe', label: t('mob.navFree') },
        { id: 'logs', icon: 'connections', label: t('mob.navLogs') },
        { id: 'settings', icon: 'sliders', label: t('mob.navMore') },
      ];
      mobNav.innerHTML = mobItems.map((it) => `
        <button type="button" class="mob-nav-btn ${state.view === it.id ? 'is-active' : ''}" data-mob-nav="${it.id}" ${it.extTab ? `data-mob-ext="${it.extTab}"` : ''}>
          ${ICONS[it.icon] || ''}
          <span>${esc(it.label)}</span>
        </button>
      `).join('');
      $$('[data-mob-nav]', mobNav).forEach((btn) => {
        btn.addEventListener('click', () => {
          if (btn.dataset.mobExt) state.extTab = btn.dataset.mobExt;
          switchView(btn.dataset.mobNav);
        });
      });
    }
  }

  function switchView(view) {
    if (view !== 'dashboard' && window.SayebanV35UI && window.SayebanV35UI.stopNicPolling) {
      window.SayebanV35UI.stopNicPolling();
    }
    state.view = view;
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== view; });
    syncChrome();
    renderActiveView();
  }

  function getActiveNodeInfo() {
    const S = state.S;
    if (!S) return { label: t('dash.autoServer'), proto: 'AUTO', code: '', ping: null };
    const sel = S.selected || 'auto';
    if (sel === 'warp') return { label: t('dash.warpServer'), proto: 'WireGuard · WARP', code: '', ping: null };
    if (sel === 'warp2') return { label: t('dash.warp2Server'), proto: 'WireGuard 2x · Warp-in-Warp', code: '', ping: null };
    if (sel === 'tor') return { label: t('dash.torServer'), proto: 'SOCKS5 · Tor Onion', code: '', ping: null };
    if (sel === 'psiphon') return { label: t('dash.psiphonServer'), proto: 'SOCKS5 · Psiphon', code: '', ping: null };
    if (sel === 'dnstt') return { label: t('dash.dnsttServer'), proto: 'DNS Tunnel · DNSTT', code: '', ping: null };
    if (sel === 'i2p') return { label: t('dash.i2pServer'), proto: 'SOCKS5 · I2P Onion', code: '', ping: null };
    if (sel === 'icmp') return { label: t('dash.icmpServer'), proto: 'ICMP · Ping Tunnel', code: '', ping: null };
    if (sel === 'auto') {
      const autoName = S.engine && S.engine.autoNowName;
      return {
        label: autoName ? `${t('dash.autoServer')} (${autoName})` : t('dash.autoServer'),
        proto: 'URLTest · Auto',
        code: '',
        ping: null,
      };
    }
    const n = (S.nodes || []).find((x) => x.id === sel);
    if (!n) return { label: t('dash.autoServer'), proto: 'AUTO', code: '', ping: null };
    const res = (S.results && S.results[n.id]) || {};
    const engDelay = S.engine && S.engine.delays ? S.engine.delays[n.id] : null;
    const ping = engDelay || res.realDelay || res.tcp || null;
    const ob = n.outbound || {};
    const net = (ob.transport && ob.transport.type) ? ob.transport.type.toUpperCase() : 'TCP';
    const sec = ob.tls && ob.tls.enabled ? (ob.tls.reality && ob.tls.reality.enabled ? 'REALITY' : 'TLS') : 'RAW';
    return {
      label: n.name,
      proto: `${String(n.protocol || '').toUpperCase()} · ${net} · ${sec}`,
      code: countryCodeOfNode(n),
      ping,
      node: n,
    };
  }

  function sortedNodes(nodes) {
    const list = [...(nodes || [])];
    list.sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return list;
  }

  function renderDashboard() {
    const root = $('#dash-root');
    if (!root || !state.S) return;
    const S = state.S;
    const lang = I18N.getLang();
    const eng = S.engine || {};
    const settings = S.settings || {};
    const mode = settings.mode || 'system';
    const routingMode = S.routingMode || 'smart';
    const status = eng.status || 'stopped';
    const isRestarting = Boolean(eng.restarting || state.busy.coreSwitch);
    const isUp = status === 'running' && !isRestarting;
    const isBusy = status === 'starting' || isRestarting || state.busy.connect;
    const coreType = ['xray', 'mihomo', 'hysteria', 'gost'].includes(settings.coreType) ? settings.coreType : 'sing-box';
    const activeInfo = getActiveNodeInfo();
    const nodes = sortedNodes(S.nodes || []);
    const hasWarp = Boolean(settings.warp && settings.warp.enabled && (settings.warp.hasPrivateKey || settings.warp.privateKey));
    const hasWarp2 = Boolean(settings.warpInWarp && settings.warpInWarp.enabled && settings.warpInWarp.innerPrivateKey);
    const hasTor = Boolean(S.tor && S.tor.status === 'running');
    const sidecars = S.sidecars || {};
    const hasPsiphon = Boolean(sidecars.psiphon && sidecars.psiphon.status === 'running');
    const hasDnstt = Boolean(sidecars.dnstt && sidecars.dnstt.status === 'running');
    const hasI2p = Boolean(sidecars.i2p && sidecars.i2p.status === 'running');
    const hasIcmp = Boolean(sidecars.icmp && sidecars.icmp.status === 'running');

    const activeConns = (eng.activeCount != null ? eng.activeCount : state.logs.active.length) || 0;
    const speedDown = formatSpeed(eng.speed ? eng.speed.down : 0);
    const speedUp = formatSpeed(eng.speed ? eng.speed.up : 0);
    const totalDown = formatBytes(eng.totals ? eng.totals.download : 0);
    const totalUp = formatBytes(eng.totals ? eng.totals.upload : 0);
    const pingText = activeInfo.ping ? `${fmtNum(activeInfo.ping)} ms` : '—';

    // Top domains from real logs
    const domainCounts = new Map();
    for (const item of [...state.logs.active, ...state.logs.history.slice(0, 120)]) {
      const h = item && item.host;
      if (!h || h === 'نامشخص' || /^[\d.:]+$/.test(h)) continue;
      const parts = String(h).split('.');
      const short = parts.length >= 2 ? parts.slice(-2).join('.') : h;
      domainCounts.set(short, (domainCounts.get(short) || 0) + 1);
    }
    const topDests = Array.from(domainCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([d]) => d);

    // Subscription quota card
    const sub = (S.subscriptions || []).find((x) => x.usage && x.usage.total) || (S.subscriptions || [])[0] || null;
    let subHtml = '';
    if (!sub) {
      subHtml = `
        <p class="caption">${esc(t('dash.noSub'))}</p>
        <button type="button" class="btn primary small" id="dash-add-sub">${ICONS.plus} ${esc(t('dash.addSubCta'))}</button>
      `;
    } else {
      const u = sub.usage || {};
      const total = Number(u.total || 0);
      const used = Number(u.upload || 0) + Number(u.download || 0);
      const rem = Math.max(0, total - used);
      const pct = total > 0 ? Math.max(2, Math.min(100, Math.round((rem / total) * 100))) : 100;
      const days = u.expire ? Math.max(0, Math.ceil((u.expire * 1000 - Date.now()) / 86400000)) : null;
      subHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <strong style="font-size:13px">${esc(sub.name)}</strong>
          ${days != null ? `<span class="caption">${fmtNum(days)} ${esc(t('dash.daysLeft'))}</span>` : ''}
        </div>
        <div class="caption num" style="margin-top:4px">
          ${total > 0 ? `${esc(formatBytes(rem))} ${esc(t('dash.remainingOf'))} ${esc(formatBytes(total))}` : `${fmtNum(sub.count || 0)} ${esc(t('subs.configsCount'))} · ${esc(t('dash.unlimited'))}`}
        </div>
        <div class="sub-progress"><div class="sub-progress-fill" style="width:${pct}%"></div></div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="caption">${pct}%</span>
          <button type="button" class="btn ghost small" id="dash-sync-sub" data-sub-id="${esc(sub.id)}">${ICONS.refresh} ${esc(t('dash.renewSub'))}</button>
        </div>
      `;
    }

    const lossText = state.advPing && state.advPing.loss != null ? `${fmtNum(state.advPing.loss)}%` : '0%';
    const dnsSafeText = state.dnsLeak && state.dnsLeak.leakDetected ? t('dash.leakYes') : t('dash.safeNo');

    root.innerHTML = `
      <div class="dash-bento">
        <div class="dash-primary-col">
          <section class="hero-card">
            <div class="hero-top">
              <div class="power-wrap">
                <button type="button" class="power-core ${isUp ? 'is-up' : ''} ${isBusy ? 'is-busy' : ''}" id="hero-power-btn" ${isBusy ? 'disabled' : ''}>
                  ${ICONS.power}
                  <span>${esc(isBusy ? t('powerStarting') : (isUp ? t('powerStop') : t('powerStart')))}</span>
                </button>
              </div>
              <div class="hero-summary">
                <div class="hero-headline">
                  <h2>${esc(isRestarting ? t('restarting') : (isUp ? t('connected') : (isBusy ? t('connecting') : t('ready'))))}</h2>
                  <p>${esc(isUp ? t('connectedHint') : t('readyHint'))}</p>
                </div>
                ${eng.error ? `<div class="hero-error">${esc(eng.error)}</div>` : ''}
                ${eng.warning ? `<div class="hero-error" style="border-color:rgba(245,158,11,0.45);color:var(--warn-text);background:rgba(245,158,11,0.12)">${esc(eng.warning)}</div>` : ''}
                ${coreType === 'sing-box' && eng.singboxBinaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(t('dash.engineMissing'))}</div>
                    <button type="button" class="btn primary small" id="dash-install-engine" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-engine') ? (S.installer.message || '...') : t('dash.engineInstall'))}
                    </button>
                    ${(S.installer && S.installer.error && S.installer.kind === 'install-engine') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
                  </div>` : ''}
                ${coreType === 'xray' && eng.xrayBinaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(t('dash.xrayMissing'))}</div>
                    <button type="button" class="btn primary small" id="dash-install-xray" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-xray') ? (S.installer.message || '...') : t('dash.xrayInstall'))}
                    </button>
                    ${(S.installer && S.installer.error && S.installer.kind === 'install-xray') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
                  </div>` : ''}
                ${coreType === 'mihomo' && eng.mihomoBinaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(t('dash.mihomoMissing'))}</div>
                    <button type="button" class="btn primary small" id="dash-install-mihomo" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-mihomo') ? (S.installer.message || '...') : t('dash.mihomoInstall'))}
                    </button>
                    ${(S.installer && S.installer.error && S.installer.kind === 'install-mihomo') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
                  </div>` : ''}
                ${coreType === 'hysteria' && eng.hysteriaBinaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(I18N.getLang() === 'en' ? 'Hysteria2 standalone binary is not installed yet.' : 'باینری هسته مستقل Hysteria2 نصب نیست.')}</div>
                    <button type="button" class="btn primary small" id="dash-install-hysteria" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-hysteria') ? (S.installer.message || '...') : (I18N.getLang() === 'en' ? 'Install Hysteria2' : 'نصب Hysteria2'))}
                    </button>
                  </div>` : ''}
                ${coreType === 'gost' && eng.gostBinaryExists === false ? `
                  <div class="hero-error">
                    <div>${esc(I18N.getLang() === 'en' ? 'GoST v3 binary is not installed yet.' : 'باینری هسته GoST v3 نصب نیست.')}</div>
                    <button type="button" class="btn primary small" id="dash-install-gost" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-gost') ? (S.installer.message || '...') : (I18N.getLang() === 'en' ? 'Install GoST v3' : 'نصب GoST v3'))}
                    </button>
                  </div>` : ''}
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <span class="caption">${esc(t('dash.coreActiveLabel'))}:</span>
                    <div class="core-switch-bar" role="group" aria-label="Core Engine">
                      <button type="button" class="core-switch-btn ltr ${coreType === 'sing-box' ? 'is-active' : ''}" data-core-switch="sing-box" ${state.busy.coreSwitch ? 'disabled' : ''}>sing-box</button>
                      <button type="button" class="core-switch-btn ltr ${coreType === 'xray' ? 'is-active' : ''}" data-core-switch="xray" ${state.busy.coreSwitch ? 'disabled' : ''}>Xray-core</button>
                      <button type="button" class="core-switch-btn ltr ${coreType === 'mihomo' ? 'is-active' : ''}" data-core-switch="mihomo" ${state.busy.coreSwitch ? 'disabled' : ''}>Mihomo</button>
                      <button type="button" class="core-switch-btn ltr ${coreType === 'hysteria' ? 'is-active' : ''}" data-core-switch="hysteria" ${state.busy.coreSwitch ? 'disabled' : ''}>Hysteria2</button>
                      <button type="button" class="core-switch-btn ltr ${coreType === 'gost' ? 'is-active' : ''}" data-core-switch="gost" ${state.busy.coreSwitch ? 'disabled' : ''}>GoST</button>
                    </div>
                  </div>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                    <select class="input select-chip" id="dash-core-mode" aria-label="Core Selection Mode">
                      <option value="auto" ${(settings.coreSelectionMode || 'auto') === 'auto' ? 'selected' : ''}>${esc(I18N.getLang() === 'en' ? 'Auto Core' : 'انتخاب خودکار هسته')}</option>
                      <option value="ask" ${settings.coreSelectionMode === 'ask' ? 'selected' : ''}>${esc(I18N.getLang() === 'en' ? 'Ask Before Switch' : 'پرسش قبل از تغییر')}</option>
                      <option value="manual" ${settings.coreSelectionMode === 'manual' ? 'selected' : ''}>${esc(I18N.getLang() === 'en' ? 'Manual Only' : 'فقط دستی')}</option>
                    </select>
                    ${eng.xrayBinaryExists === false && coreType !== 'xray' ? `
                      <button type="button" class="btn ghost small" id="hero-install-xray" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                        ${ICONS.plus} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-xray') ? (S.installer.message || '...') : t('dash.xrayInstall'))}
                      </button>` : ''}
                    ${eng.mihomoBinaryExists === false && coreType !== 'mihomo' ? `
                      <button type="button" class="btn ghost small" id="hero-install-mihomo" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                        ${ICONS.plus} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-mihomo') ? (S.installer.message || '...') : t('dash.mihomoInstall'))}
                      </button>` : ''}
                  </div>
                </div>
                <div class="preset-quick-bar" role="group" aria-label="${esc(I18N.getLang() === 'en' ? 'Scenario Presets' : 'پریست‌های سریع')}">
                  ${[
                    { id: 'balanced', fa: 'متعادل', en: 'Balanced' },
                    { id: 'gaming', fa: 'گیمینگ', en: 'Gaming' },
                    { id: 'ai_dev', fa: 'هوش مصنوعی', en: 'AI & Dev' },
                    { id: 'streaming', fa: 'استریم', en: 'Streaming' },
                    { id: 'antidpi', fa: 'ضد DPI', en: 'Anti-DPI' },
                  ].map((p) => {
                    const activePreset = (settings.usageProfile || 'balanced') === p.id;
                    return `<button type="button" class="preset-chip-btn ${activePreset ? 'is-active' : ''}" data-scenario-preset="${p.id}" aria-pressed="${activePreset ? 'true' : 'false'}">${esc(I18N.getLang() === 'en' ? p.en : p.fa)}</button>`;
                  }).join('')}
                  <button type="button" class="preset-chip-btn is-ab" id="dash-ab-test-btn">${esc(I18N.getLang() === 'en' ? 'A/B Test Anti-DPI' : 'تست A/B ضد DPI')}</button>
                  <button type="button" class="preset-chip-btn" id="dash-antidpi-v43-btn">${esc(t('antiDpi43.openBtn') || (I18N.getLang() === 'en' ? 'Anti-DPI Pro' : 'ضد DPI پیشرفته'))}</button>
                </div>
                <div class="server-switcher-box">
                  <div class="server-sw-info">
                    ${flagImg(activeInfo.code, 22) || `<span class="proto-tag">${esc((activeInfo.proto || 'AUTO').split(' ')[0])}</span>`}
                    <div class="server-sw-text">
                      <select class="server-sw-select" id="hero-server-select" aria-label="Active Server">
                        <option value="auto" ${S.selected === 'auto' ? 'selected' : ''}>⚡ ${esc(t('dash.autoServer'))}</option>
                        ${hasWarp ? `<option value="warp" ${S.selected === 'warp' ? 'selected' : ''}>☁ ${esc(t('dash.warpServer'))}</option>` : ''}
                        ${hasWarp2 ? `<option value="warp2" ${S.selected === 'warp2' ? 'selected' : ''}>🛡 ${esc(t('dash.warp2Server'))}</option>` : ''}
                        ${hasTor ? `<option value="tor" ${S.selected === 'tor' ? 'selected' : ''}>🧅 ${esc(t('dash.torServer'))}</option>` : ''}
                        ${hasPsiphon ? `<option value="psiphon" ${S.selected === 'psiphon' ? 'selected' : ''}>🌐 ${esc(t('dash.psiphonServer'))}</option>` : ''}
                        ${hasDnstt ? `<option value="dnstt" ${S.selected === 'dnstt' ? 'selected' : ''}>🛰 ${esc(t('dash.dnsttServer'))}</option>` : ''}
                        ${hasI2p ? `<option value="i2p" ${S.selected === 'i2p' ? 'selected' : ''}>🕶 ${esc(t('dash.i2pServer'))}</option>` : ''}
                        ${hasIcmp ? `<option value="icmp" ${S.selected === 'icmp' ? 'selected' : ''}>📡 ${esc(t('dash.icmpServer'))}</option>` : ''}
                        ${nodes.map((n) => {
                          const r = (S.results && S.results[n.id]) || {};
                          const ms = (eng.delays && eng.delays[n.id]) || r.realDelay || r.tcp;
                          const pinPrefix = n.pinned ? '📌 ' : '';
                          return `<option value="${esc(n.id)}" ${S.selected === n.id ? 'selected' : ''}>${pinPrefix}${esc(n.name)}${ms ? ` (${ms}ms)` : ''}</option>`;
                        }).join('')}
                      </select>
                      <div class="server-sw-sub">
                        <span>${esc(activeInfo.proto)}</span>
                        <span>·</span>
                        <span>${fmtNum(nodes.length)} ${esc(t('dash.activeNodeCount'))}</span>
                      </div>
                    </div>
                  </div>
                  <div class="server-sw-metrics">
                    <svg class="spark-ping" viewBox="0 0 60 22" aria-hidden="true">
                      <polyline fill="none" stroke="var(--teal)" stroke-width="1.8" stroke-linecap="round" points="2,16 12,13 22,17 34,8 46,11 58,5"/>
                    </svg>
                    <span class="ping-pill ltr">${esc(pingText)}</span>
                    <button type="button" class="icon-btn" id="hero-ping-one" title="${esc(t('dash.switchServer'))}">${ICONS.refresh}</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="kpi-strip">
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.activeConns'))}</span>
                <strong class="kpi-val">${fmtNum(activeConns)}</strong>
                <span class="kpi-sub">${esc(t('dash.maxLimit'))}</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.livePing'))}</span>
                <strong class="kpi-val ltr">${esc(pingText)}</strong>
                <span class="kpi-sub">${esc(t('dash.stable'))}</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.uploadSpeed'))}</span>
                <strong class="kpi-val ltr">${esc(speedUp)}</strong>
                <span class="kpi-sub is-indigo">${esc(t('dash.totalUp'))}: <bdi class="ltr">${esc(totalUp)}</bdi></span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-label">${esc(t('dash.downloadSpeed'))}</span>
                <strong class="kpi-val ltr">${esc(speedDown)}</strong>
                <span class="kpi-sub">${esc(t('dash.totalDown'))}: <bdi class="ltr">${esc(totalDown)}</bdi></span>
              </div>
            </div>

            <div class="live-chart-wrap">
              <div class="live-chart-head">
                <strong>${esc(t('dash.liveChartTitle'))}</strong>
                <div class="legend-dots">
                  <span><i style="background:#2dd4bf"></i> ${esc(t('dash.downloadSpeed'))}</span>
                  <span><i style="background:#818cf8"></i> ${esc(t('dash.uploadSpeed'))}</span>
                </div>
              </div>
              <canvas id="speed-canvas" width="760" height="145"></canvas>
            </div>
          </section>

          <section class="card" style="border-color:rgba(45,212,191,0.34);background:linear-gradient(135deg,rgba(45,212,191,0.08),rgba(56,189,248,0.05))">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.zap} ${esc(t('dash.magicFreeTitle'))}</h3>
              <button type="button" class="btn ghost small" id="dash-open-freehub">${ICONS.extensions} ${esc(t('dash.magicFreeHubBtn'))}</button>
            </div>
            <p class="caption" style="margin:4px 0 12px">${esc(t('dash.magicFreeSub'))}</p>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
              <button type="button" class="btn primary" id="dash-magic-free" ${state.busy.magicFree ? 'disabled' : ''}>
                ${ICONS.zap} ${esc(state.busy.magicFree ? t('dash.magicFreeWorking') : t('dash.magicFreeBtn'))}
              </button>
              <button type="button" class="btn ghost" id="dash-race-btn" ${state.busy.race ? 'disabled' : ''} title="${esc(t('dash.raceHint'))}">
                ${ICONS.route} ${esc(state.busy.race ? t('dash.raceBusy') : t('dash.raceBtn'))}
              </button>
              <span class="caption">${fmtNum(S.freeFeedsCount || 3)} ${esc(I18N.getLang() === 'en' ? 'curated free feeds + WARP + Fragment' : 'منبع رایگان معتبر + WARP + ضدسانسور خودکار')}</span>
            </div>
            <div class="dash-cfgless-grid">
              <button type="button" class="dash-cfgless-item is-firefox" id="dash-firefox-vpn-btn">
                <span class="dash-cfgless-icon" aria-hidden="true">🦊</span>
                <span class="dash-cfgless-copy">
                  <strong>${esc(t('dash.ffVpnCardTitle'))}</strong>
                  <small>${esc(t('dash.ffVpnCardSub'))}</small>
                </span>
              </button>
              <button type="button" class="dash-cfgless-item" id="dash-aether-btn">
                <span class="dash-cfgless-icon" aria-hidden="true">🛡️</span>
                <span class="dash-cfgless-copy">
                  <strong>${esc(t('dash.aetherCardTitle'))}</strong>
                  <small>${esc(t('dash.aetherCardSub'))}</small>
                </span>
              </button>
              <button type="button" class="dash-cfgless-item" id="dash-riseup-btn">
                <span class="dash-cfgless-icon" aria-hidden="true">🕊️</span>
                <span class="dash-cfgless-copy">
                  <strong>${esc(t('dash.riseupCardTitle'))}</strong>
                  <small>${esc(t('dash.riseupCardSub'))}</small>
                </span>
              </button>
            </div>
          </section>

          ${renderUnblockerCardHtml('dash')}

          <section class="card">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.connections} ${esc(t('dash.trafficAnalysis'))}</h3>
              <button type="button" class="btn ghost small" id="dash-view-logs">${esc(t('dash.viewFullLogs'))}</button>
            </div>
            <div class="analysis-card">
              <div>
                <div style="font-size:13px;font-weight:700">${esc(t('dash.monitoringReady'))}</div>
                <p class="caption" style="margin:4px 0 8px">${esc(t('dash.monitoringHint'))}</p>
                <div class="caption">${esc(t('dash.topDestinations'))}:</div>
                <div class="dest-chips">
                  ${(topDests.length ? topDests : ['Cloudflare', 'DNS-Over-HTTPS', 'sing-box']).map((d) => `<span class="dest-chip ltr">${esc(d)}</span>`).join('')}
                </div>
                <div class="analysis-foot">
                  <span>${esc(t('dash.dnsLeakLabel'))}: <strong>${esc(dnsSafeText)}</strong></span>
                  <span>${esc(t('dash.packetLossLabel'))}: <strong class="ltr">${esc(lossText)}</strong></span>
                  <span>${esc(t('dash.activeProtoLabel'))}: <strong class="ltr">${esc(activeInfo.proto)}</strong></span>
                </div>
              </div>
              <div class="radar-wrap ${isUp ? 'is-live' : 'is-idle'}" style="--radar-dur:${isUp ? Math.max(1.8, Math.min(5.5, 4.8 - ((Number(eng.speed?.down || 0) + Number(eng.speed?.up || 0)) / 500000))).toFixed(2) : '5'}s">
                ${(() => {
                  const combined = [...state.logs.active, ...state.logs.history.slice(0, 80)];
                  const seenHost = new Map();
                  let cntProxy = 0; let cntDirect = 0; let cntBlock = 0;
                  for (const it of combined) {
                    const rt = String((it && it.route && it.route.type) || (it && it.status === 'blocked' ? 'block' : '') || '').toLowerCase();
                    if (rt === 'block' || it.status === 'blocked') cntBlock++;
                    else if (rt === 'direct') cntDirect++;
                    else cntProxy++;
                    const host = (it && it.host) || '';
                    if (!host || host === 'نامشخص') continue;
                    const prev = seenHost.get(host);
                    const bytes = Number((it.download || 0) + (it.upload || 0));
                    if (!prev) seenHost.set(host, { item: it, host, bytes, route: rt || 'proxy', active: it.status === 'active' });
                    else { prev.bytes += bytes; if (it.status === 'active') prev.active = true; }
                  }
                  const entries = Array.from(seenHost.values()).slice(0, 14);
                  const blips = entries.map((e) => {
                    let hash = 0;
                    for (let i = 0; i < e.host.length; i++) hash = ((hash << 5) - hash + e.host.charCodeAt(i)) | 0;
                    const angle = (Math.abs(hash) % 360) * (Math.PI / 180);
                    const dist = e.active ? 22 + (Math.abs(hash >> 3) % 18) : (e.route === 'block' ? 54 + (Math.abs(hash >> 5) % 10) : 38 + (Math.abs(hash >> 4) % 20));
                    const cx = (80 + Math.cos(angle) * dist).toFixed(1);
                    const cy = (80 + Math.sin(angle) * dist).toFixed(1);
                    const color = e.route === 'block' ? '#f43f5e' : (e.route === 'direct' ? '#38bdf8' : '#2dd4bf');
                    const r = Math.max(2.6, Math.min(6, 2.6 + Math.log10(Math.max(1, e.bytes / 1024))));
                    const tip = `${e.host} · ${e.item.process || 'system'} · ${e.route.toUpperCase()} · ${formatBytes(e.bytes)}${e.active ? ' (LIVE)' : ''}`;
                    return `<circle class="radar-blip" cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="${color}" style="color:${color}" opacity="${e.active ? '1' : '0.78'}" data-tip="${esc(tip)}"/>`;
                  }).join('');
                  const totalShown = state.logs.active.length;
                  const statusLabel = isUp
                    ? (totalShown > 0 ? `${fmtNum(totalShown)} فعال` : (I18N.getLang() === 'en' ? 'Monitoring' : 'در حال پایش'))
                    : (I18N.getLang() === 'en' ? 'Idle' : 'متوقف');
                  return `
                    <svg class="radar-svg" viewBox="0 0 160 160" role="img" aria-label="Traffic Radar">
                      <defs>
                        <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
                          <stop offset="0%" stop-color="${isUp ? 'rgba(45,212,191,0.20)' : 'rgba(148,163,184,0.08)'}"/>
                          <stop offset="100%" stop-color="rgba(15,23,42,0.04)"/>
                        </radialGradient>
                      </defs>
                      <circle cx="80" cy="80" r="68" fill="url(#radarBg)" stroke="${isUp ? 'rgba(56,189,248,0.34)' : 'rgba(148,163,184,0.22)'}" stroke-width="1"/>
                      <circle cx="80" cy="80" r="46" fill="none" stroke="rgba(56,189,248,0.18)" stroke-dasharray="3 3"/>
                      <circle cx="80" cy="80" r="24" fill="none" stroke="${isUp ? 'rgba(45,212,191,0.32)' : 'rgba(148,163,184,0.18)'}"/>
                      <line x1="12" y1="80" x2="148" y2="80" stroke="rgba(56,189,248,0.14)"/>
                      <line x1="80" y1="12" x2="80" y2="148" stroke="rgba(56,189,248,0.14)"/>
                      <path class="radar-sweep" d="M80,80 L80,12 A68,68 0 0,1 136,44 Z" fill="rgba(45,212,191,0.24)"/>
                      <circle cx="80" cy="80" r="4" fill="${isUp ? '#2dd4bf' : '#64748b'}" data-tip="${esc(I18N.getLang() === 'en' ? `Core: ${statusLabel} · Proxy ${cntProxy} / Direct ${cntDirect} / Block ${cntBlock}` : `وضعیت: ${statusLabel} · پروکسی ${fmtNum(cntProxy)} / مستقیم ${fmtNum(cntDirect)} / مسدود ${fmtNum(cntBlock)}`)}"/>
                      ${blips}
                    </svg>
                    <span class="radar-status-tag">${esc(statusLabel)}</span>
                  `;
                })()}
              </div>
            </div>
            <div class="radar-legend">
              ${(() => {
                const allLogs = [...state.logs.active, ...state.logs.history.slice(0, 80)];
                let p = 0; let d = 0; let b = 0;
                for (const it of allLogs) {
                  const rt = String((it && it.route && it.route.type) || '').toLowerCase();
                  if (rt === 'block' || it.status === 'blocked') b++;
                  else if (rt === 'direct') d++;
                  else p++;
                }
                return `
                  <span><i style="background:#2dd4bf"></i>${esc(I18N.getLang() === 'en' ? 'Proxy' : 'پروکسی')}: <strong class="ltr">${fmtNum(p)}</strong></span>
                  <span><i style="background:#38bdf8"></i>${esc(I18N.getLang() === 'en' ? 'Direct' : 'مستقیم')}: <strong class="ltr">${fmtNum(d)}</strong></span>
                  <span><i style="background:#f43f5e"></i>${esc(I18N.getLang() === 'en' ? 'Blocked' : 'مسدود')}: <strong class="ltr">${fmtNum(b)}</strong></span>
                  <span><i style="background:#a78bfa"></i>${esc(I18N.getLang() === 'en' ? 'Active' : 'فعال')}: <strong class="ltr">${fmtNum(activeConns)}</strong></span>
                `;
              })()}
            </div>
            <div class="flow-graph-wrap">
              ${(() => {
                const allLogs = [...state.logs.active, ...state.logs.history.slice(0, 60)];
                const appBytes = new Map();
                const routeBytes = { proxy: 0, direct: 0, block: 0 };
                const destBytes = new Map();
                for (const it of allLogs) {
                  const vol = Math.max(1, Number((it && it.download) || 0) + Number((it && it.upload) || 0));
                  const appName = String((it && (it.process || it.app)) || 'System').slice(0, 14);
                  appBytes.set(appName, (appBytes.get(appName) || 0) + vol);
                  const rt = String((it && it.route && it.route.type) || (it && it.status === 'blocked' ? 'block' : '') || 'proxy').toLowerCase();
                  if (rt === 'block') routeBytes.block += vol;
                  else if (rt === 'direct') routeBytes.direct += vol;
                  else routeBytes.proxy += vol;
                  const host = String((it && it.host) || '').trim();
                  if (host && host !== 'نامشخص') destBytes.set(host.slice(0, 18), (destBytes.get(host.slice(0, 18)) || 0) + vol);
                }
                const topApps = Array.from(appBytes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
                const topDests = Array.from(destBytes.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
                const coreLabel = String(settings.coreType || 'sing-box').toUpperCase();
                const srvLabel = String(activeInfo.name || 'Proxy').slice(0, 15);
                const totalVol = Math.max(1, routeBytes.proxy + routeBytes.direct + routeBytes.block);
                const strokeW = (v) => Math.max(1.2, Math.min(4.8, 1.2 + (v / totalVol) * 3.8)).toFixed(2);
                const appYs = [30, 74, 118];
                const rtMeta = [
                  { id: 'proxy', label: srvLabel, color: '#2dd4bf', y: 30, vol: routeBytes.proxy },
                  { id: 'direct', label: lang === 'en' ? 'Direct' : 'مستقیم', color: '#38bdf8', y: 74, vol: routeBytes.direct },
                  { id: 'block', label: lang === 'en' ? 'Blocked' : 'مسدود', color: '#f43f5e', y: 118, vol: routeBytes.block },
                ];
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                    <strong style="font-size:11.5px">${esc(lang === 'en' ? 'Live Traffic Flow Path' : 'نمودار جریان زنده ترافیک')}</strong>
                    <span class="caption ltr" style="margin:0">${allLogs.length ? `${esc(coreLabel)} · ${fmtNum(allLogs.length)} flows` : (lang === 'en' ? 'Waiting for live traffic…' : 'در انتظار ترافیک زنده…')}</span>
                  </div>
                  ${allLogs.length === 0 ? `<div class="caption" style="margin:6px 0;text-align:center">${esc(lang === 'en' ? 'No recorded flows yet. Connect and browse to visualize real paths.' : 'هنوز مسیری ثبت نشده است؛ پس از اتصال و مرور، مسیر واقعی ترافیک اینجا ترسیم می‌شود.')}</div>` : `
                    <svg class="flow-svg" viewBox="0 0 640 148" role="img" aria-label="Traffic Flow Graph">
                      ${topApps.map(([name, vol], idx) => {
                        const y = appYs[idx];
                        return `
                          <path d="M126,${y} C185,${y} 185,74 238,74" fill="none" stroke="#818cf8" stroke-opacity="0.62" stroke-width="${strokeW(vol)}" class="${isUp ? 'flow-edge-anim' : ''}" data-tip="${esc(`${name} → ${coreLabel} · ${formatBytes(vol)}`)}"/>
                          <g class="flow-node" data-tip="${esc(`${name} · ${formatBytes(vol)}`)}">
                            <rect x="8" y="${y - 14}" width="118" height="28" rx="7" fill="var(--surface-2)" stroke="rgba(129,140,248,0.45)"/>
                            <text x="67" y="${y + 4}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="600">${esc(name)}</text>
                          </g>
                        `;
                      }).join('')}
                      <g class="flow-node" data-tip="${esc(`${coreLabel} · ${isUp ? 'ONLINE' : 'IDLE'}`)}">
                        <rect x="238" y="54" width="98" height="40" rx="9" fill="var(--accent-soft)" stroke="var(--teal)" stroke-width="1.5"/>
                        <text x="287" y="71" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="800">${esc(coreLabel)}</text>
                        <text x="287" y="85" text-anchor="middle" fill="var(--teal)" font-size="9">${isUp ? 'ACTIVE' : 'IDLE'}</text>
                      </g>
                      ${rtMeta.map((rm) => `
                        <path d="M336,74 C382,74 382,${rm.y} 420,${rm.y}" fill="none" stroke="${rm.color}" stroke-opacity="${rm.vol ? '0.78' : '0.2'}" stroke-width="${rm.vol ? strokeW(rm.vol) : '1'}" class="${isUp && rm.vol ? 'flow-edge-anim' : ''}" data-tip="${esc(`${rm.label} · ${formatBytes(rm.vol)}`)}"/>
                        <g class="flow-node" data-tip="${esc(`${rm.label} · ${formatBytes(rm.vol)}`)}">
                          <rect x="420" y="${rm.y - 14}" width="92" height="28" rx="7" fill="var(--surface-2)" stroke="${rm.color}" stroke-opacity="${rm.vol ? '0.7' : '0.25'}"/>
                          <text x="466" y="${rm.y + 4}" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">${esc(rm.label)}</text>
                        </g>
                      `).join('')}
                      ${topDests.map(([host, vol], idx) => {
                        const y = appYs[idx];
                        return `
                          <path d="M512,30 C530,30 530,${y} 546,${y}" fill="none" stroke="#2dd4bf" stroke-opacity="0.45" stroke-width="${strokeW(vol)}"/>
                          <g class="flow-node" data-tip="${esc(`${host} · ${formatBytes(vol)}`)}">
                            <rect x="546" y="${y - 13}" width="88" height="26" rx="6" fill="var(--surface)" stroke="rgba(45,212,191,0.35)"/>
                            <text x="590" y="${y + 4}" text-anchor="middle" fill="var(--text-dim)" font-size="9.5">${esc(host)}</text>
                          </g>
                        `;
                      }).join('')}
                    </svg>
                  `}
                `;
              })()}
            </div>
          </section>

          ${renderAdvisorCardHtml()}
        </div>

        <aside class="dash-side-col">
          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.route} ${esc(t('dash.connectionMode'))}</h3></div>
            <div class="mode-list">
              ${(() => {
                const feat = getCoreFeatureSupport(coreType);
                const tunDisabled = !feat.tun;
                const tunNote = lang === 'en' ? 'sing-box / Mihomo only' : 'فقط sing-box / Mihomo';
                return `
                  <button type="button" class="mode-card-btn ${mode === 'tun' ? 'is-active' : ''} ${tunDisabled ? 'is-core-disabled' : ''}" data-mode="tun" ${tunDisabled ? 'disabled' : ''} title="${tunDisabled ? esc(lang === 'en' ? `TUN mode is not supported by ${CORE_DISPLAY_SHORT[coreType] || coreType}` : `حالت TUN در هسته ${CORE_DISPLAY_SHORT[coreType] || coreType} پشتیبانی نمی‌شود`) : ''}">
                    <span class="mode-icon">${ICONS.shield}</span>
                    <span class="mode-copy">
                      <strong>${esc(t('dash.tunTitle'))}</strong>
                      <small>${esc(tunDisabled ? tunNote : t('dash.tunSub'))}</small>
                    </span>
                    <span class="mode-tag">${esc(tunDisabled ? (CORE_DISPLAY_SHORT[coreType] || coreType) : (settings.gamingMode ? t('dash.gamingUdp') : t('dash.recommended')))}</span>
                  </button>`;
              })()}
              <button type="button" class="mode-card-btn ${mode === 'system' ? 'is-active' : ''}" data-mode="system" ${S.app && S.app.capabilities && !S.app.capabilities.systemProxy ? 'disabled' : ''}>
                <span class="mode-icon">${ICONS.globe}</span>
                <span class="mode-copy">
                  <strong>${esc(t('dash.sysTitle'))}</strong>
                  <small>${esc(t('dash.sysSub'))}</small>
                </span>
                <span class="mode-tag">${esc(t('dash.noAdmin'))}</span>
              </button>
              <button type="button" class="mode-card-btn ${mode === 'local' ? 'is-active' : ''}" data-mode="local">
                <span class="mode-icon">${ICONS.lan}</span>
                <span class="mode-copy">
                  <strong>${esc(t('dash.localTitle'))}</strong>
                  <small>${esc(t('dash.localSub'))}</small>
                </span>
                <span class="mode-tag">${esc(t('dash.manual'))}</span>
              </button>
            </div>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('dash.smartRouting'))}</h3></div>
            <div class="route-seg">
              <button type="button" class="route-seg-btn ${routingMode === 'global' ? 'is-active' : ''}" data-route-mode="global">${esc(t('dash.routeGlobal'))}</button>
              <button type="button" class="route-seg-btn ${routingMode === 'smart' ? 'is-active' : ''}" data-route-mode="smart">${esc(t('dash.routeSmart'))}</button>
              <button type="button" class="route-seg-btn ${routingMode === 'direct' ? 'is-active' : ''}" data-route-mode="direct">${esc(t('dash.routeDirect'))}</button>
            </div>
            <label class="check-row" style="margin-top:10px;margin-bottom:0">
              <input type="checkbox" id="dash-iran-bypass" ${S.rules && S.rules.iranDirect ? 'checked' : ''}>
              <span style="font-size:12px">${esc(t('dash.routeBypassIr'))}</span>
            </label>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.lan} ${esc(t('dash.localPortCard'))}</h3></div>
            <div class="port-box">
              <span class="port-addr ltr">${settings.allowLan ? '0.0.0.0' : '127.0.0.1'}:${esc(eng.mixedPort || settings.localPort || 2080)}</span>
              <span class="caption">HTTP / SOCKS5</span>
            </div>
            <div class="port-actions">
              <button type="button" class="btn ghost small" id="dash-copy-port">${ICONS.copy} ${esc(t('dash.copyPort'))}</button>
              <button type="button" class="btn ghost small" id="dash-lan-share">${ICONS.qr} ${esc(t('dash.lanShareBtn'))}</button>
              <button type="button" class="btn ghost small btn-test-conn" id="dash-test-conn">${ICONS.refresh} ${esc(t('dash.testConn'))}</button>
              <button type="button" class="btn ghost small" id="dash-real-speed" title="${esc(lang === 'en' ? 'Downloads up to ~512 KB through active proxy to measure real Mbps' : 'دانلود حداکثر ۵۱۲ کیلوبایت از طریق پروکسی برای اندازه‌گیری واقعی Mbps')}">${ICONS.activity} ${esc(lang === 'en' ? 'Real Speed (~512 KB)' : 'سرعت واقعی (~512 KB)')}</button>
            </div>
          </section>

          <section class="card nic-card-shell" id="dash-nic-card"></section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.rss} ${esc(t('dash.subCardTitle'))}</h3></div>
            ${subHtml}
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border-soft)">
              <button type="button" class="btn ghost small" id="dash-open-watchdog">${ICONS.shield} ${esc(lang === 'en' ? 'Watchdog' : 'پایشگر سلامت خودکار')}</button>
              <button type="button" class="btn ghost small" id="dash-open-hourly">${ICONS.activity} ${esc(lang === 'en' ? '24h Compare' : 'مقایسه ۲۴ ساعته')}</button>
            </div>
          </section>
        </aside>
      </div>
    `;

    if (window.SayebanV35UI && window.SayebanV35UI.mountNicWidget) {
      window.SayebanV35UI.mountNicWidget($('#dash-nic-card', root));
    }
    $('#dash-open-watchdog', root)?.addEventListener('click', () => {
      if (window.SayebanV35UI && window.SayebanV35UI.openWatchdogModal) {
        window.SayebanV35UI.openWatchdogModal({ toast, onUpdated: refreshStateQuiet });
      }
    });
    $('#dash-open-hourly', root)?.addEventListener('click', () => {
      if (window.SayebanV35UI && window.SayebanV35UI.openHourlyHistoryModal) {
        window.SayebanV35UI.openHourlyHistoryModal({ toast });
      }
    });

    $('#hero-power-btn', root)?.addEventListener('click', toggleConnection);
    $('#dash-install-engine', root)?.addEventListener('click', () => runInstall('install-engine'));
    $('#dash-install-xray', root)?.addEventListener('click', () => runInstall('install-xray'));
    $('#hero-install-xray', root)?.addEventListener('click', () => runInstall('install-xray'));
    $('#dash-install-mihomo', root)?.addEventListener('click', () => runInstall('install-mihomo'));
    $('#hero-install-mihomo', root)?.addEventListener('click', () => runInstall('install-mihomo'));
    $('#dash-install-hysteria', root)?.addEventListener('click', () => runInstall('install-hysteria'));
    $('#dash-install-gost', root)?.addEventListener('click', () => runInstall('install-gost'));
    $$('[data-core-switch]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        const nextCore = b.dataset.coreSwitch;
        if (!nextCore || nextCore === coreType) return;
        state.busy.coreSwitch = true;
        syncChrome();
        renderDashboard();
        try {
          await api('POST', '/api/settings', { settings: { coreType: nextCore } });
          toast(`${t('settings.coreType')}: ${nextCore}`, 'ok');
        } catch (err) { toast(err.message, 'err'); }
        finally { state.busy.coreSwitch = false; syncChrome(); renderDashboard(); }
      });
    });
    $('#dash-core-mode', root)?.addEventListener('change', async (e) => {
      const nextMode = e.target.value;
      try {
        await api('POST', '/api/settings', { settings: { coreSelectionMode: nextMode } });
        toast(I18N.getLang() === 'en' ? `Core selection mode: ${nextMode}` : `حالت انتخاب هسته: ${nextMode === 'auto' ? 'خودکار' : (nextMode === 'ask' ? 'پرسش قبل از تغییر' : 'دستی')}`, 'ok');
        syncChrome();
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    root.querySelectorAll('[data-scenario-preset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const preset = btn.getAttribute('data-scenario-preset');
        if (!preset) return;
        btn.disabled = true;
        try {
          const res = await api('POST', '/api/v3/scenario-preset', { preset });
          if (res && res.state) state.S = res.state;
          const label = I18N.getLang() === 'en'
            ? `Preset applied: ${(res && res.applied && res.applied.labelEn) || preset}`
            : `پریست فعال شد: ${(res && res.applied && res.applied.labelFa) || preset}`;
          toast(res && res.warning ? `${label} — ${res.warning}` : label, res && res.warning ? 'warn' : 'ok');
          renderDashboard();
        } catch (err) { toast(err.message, 'err'); }
        finally { btn.disabled = false; }
      });
    });
    $('#dash-ab-test-btn', root)?.addEventListener('click', () => openAntiDpiAbTestModal());
    $('#dash-antidpi-v43-btn', root)?.addEventListener('click', () => openAntiDpiV43Modal());
    bindUnblockerCard(root, 'dash', renderDashboard);
    $('#hero-server-select', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/select', { id: e.target.value });
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#hero-ping-one', root)?.addEventListener('click', () => runAdvancedPing());
    $('#dash-open-freehub', root)?.addEventListener('click', () => { state.extTab = 'configless'; switchView('extensions'); });
    $('#dash-firefox-vpn-btn', root)?.addEventListener('click', () => {
      if (window.SayebanConfiglessUI && typeof window.SayebanConfiglessUI.openFirefoxVpnModal === 'function') {
        window.SayebanConfiglessUI.openFirefoxVpnModal({
          toast,
          onNodesChanged: async () => { await refreshStateQuiet(); renderDashboard(); },
          onSelectNode: async (nodeId, connectNow) => {
            try {
              await api('POST', '/api/select', { id: nodeId });
              if (connectNow) await api('POST', '/api/connect', { id: nodeId }).catch(() => {});
              await refreshStateQuiet();
              renderDashboard();
            } catch {}
          },
        });
      } else {
        state.extTab = 'configless';
        switchView('extensions');
      }
    });
    $('#dash-aether-btn', root)?.addEventListener('click', () => {
      state.extTab = 'configless';
      switchView('extensions');
      setTimeout(() => {
        const el = document.querySelector('#cl-aether-card');
        if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('search-highlight'); setTimeout(() => el.classList.remove('search-highlight'), 2200); }
      }, 160);
    });
    $('#dash-riseup-btn', root)?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        if (window.SayebanConfiglessUI && typeof window.SayebanConfiglessUI.fetchRiseupServers === 'function') {
          await window.SayebanConfiglessUI.fetchRiseupServers({
            toast,
            onNodesChanged: async () => { await refreshStateQuiet(); renderDashboard(); },
          });
        }
      } catch {}
      finally { btn.disabled = false; }
    });
    $('#dash-magic-free', root)?.addEventListener('click', async () => {
      state.busy.magicFree = true;
      renderDashboard();
      try {
        const res = await api('POST', '/api/free/quick-connect', { connect: true });
        const summary = (res.steps && res.steps[0]) || t('common.success');
        toast(summary, res.engineWarning ? 'info' : 'ok');
        if (res.engineWarning) toast(res.engineWarning, 'err');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.magicFree = false;
        renderDashboard();
      }
    });
    $('#dash-race-btn', root)?.addEventListener('click', async () => {
      state.busy.race = true;
      renderDashboard();
      try {
        const res = await api('POST', '/api/connect/race', { connect: true });
        const win = res.winner ? `${res.winner.label}${res.winner.ms != null ? ` (${res.winner.ms}ms)` : ''}` : t('common.success');
        toast(win, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.race = false;
        renderDashboard();
      }
    });
    $('#dash-view-logs', root)?.addEventListener('click', () => switchView('logs'));
    $$('[data-mode]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('POST', '/api/settings', { settings: { mode: btn.dataset.mode } });
          renderDashboard();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-route-mode]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('POST', '/api/rules', { routingMode: btn.dataset.routeMode });
          renderDashboard();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#dash-iran-bypass', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/rules', { iranDirect: e.target.checked });
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#dash-copy-port', root)?.addEventListener('click', () => {
      copyText(`127.0.0.1:${eng.mixedPort || settings.localPort || 2080}`);
    });
    $('#dash-lan-share', root)?.addEventListener('click', openLanShareModal);
    $('#dash-test-conn', root)?.addEventListener('click', () => runIpCheck());
    $('#dash-real-speed', root)?.addEventListener('click', async () => {
      const btn = $('#dash-real-speed', root);
      if (btn) btn.disabled = true;
      try {
        const res = await api('POST', '/api/v3/verify-traffic', { measureThroughput: true });
        const tp = res && res.throughputMbps;
        const ok = Boolean(res && res.passed);
        toast(
          ok
            ? (tp != null
              ? (I18N.getLang() === 'en' ? `Real speed: ${tp} Mbps` : `سرعت واقعی دانلود: ${tp} Mbps`)
              : (I18N.getLang() === 'en' ? 'Connected (throughput probe unavailable)' : 'اتصال سالم بود (پاسخ تست سرعت دریافت نشد)'))
            : (res && (res.summaryFa || res.summary) || (I18N.getLang() === 'en' ? 'Proxy traffic check failed' : 'تست عبور ترافیک ناموفق بود')),
          ok ? 'ok' : 'err',
        );
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    $('#dash-add-sub', root)?.addEventListener('click', () => switchView('subscriptions'));
    $('#dash-sync-sub', root)?.addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.subId;
      try {
        await api('POST', `/api/subscriptions/${id}/update`, {});
        toast(t('common.success'), 'ok');
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    bindAdvisorHandlers(root);

    drawTrafficChart();
  }

  async function refreshAdvisor() {
    try {
      const res = await api('GET', '/api/advisor');
      state.advisor = res;
      if (state.view === 'dashboard') renderDashboard();
      else if (state.view === 'diagnostics') renderDiagnostics();
      else if (state.view === 'settings') renderSettings();
    } catch {}
  }

  function renderAdvisorCardHtml() {
    const adv = state.advisor;
    const list = (adv && adv.suggestions) || [];
    const lang = I18N.getLang();
    return `
      <section class="card">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.zap} ${esc(t('advisor.title'))}</h3>
          <button type="button" class="btn ghost small" data-adv-refresh="1">${ICONS.refresh} ${esc(t('advisor.refresh'))}</button>
        </div>
        ${list.length === 0
          ? `<div class="caption">${esc(t('advisor.allGood'))}</div>`
          : `<div class="advisor-list">
              ${list.slice(0, 4).map((s, idx) => `
                <div class="advisor-item sev-${esc(s.severity || 'low')}">
                  <div class="advisor-copy">
                    <div class="advisor-head">
                      <span class="sev-pill">${esc(t(`advisor.${s.severity || 'low'}`))}</span>
                      <span>${esc(lang === 'en' ? s.titleEn : s.titleFa)}</span>
                    </div>
                    <div class="caption">${esc(lang === 'en' ? s.descEn : s.descFa)}</div>
                  </div>
                  <button type="button" class="btn primary small" data-adv-apply="${idx}">
                    ${esc(lang === 'en' ? s.actionLabelEn : s.actionLabelFa)}
                  </button>
                </div>
              `).join('')}
            </div>`
        }
      </section>
    `;
  }

  function bindAdvisorHandlers(root) {
    $('[data-adv-refresh]', root)?.addEventListener('click', refreshAdvisor);
    $$('[data-adv-apply]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.advApply);
        const s = state.advisor && state.advisor.suggestions && state.advisor.suggestions[idx];
        if (!s || !s.action) return;
        try {
          if (s.action.type === 'open-diagnostics') {
            switchView('diagnostics');
            return;
          }
          if (s.action.type === 'open-rules') {
            switchView('rules');
            return;
          }
          if (s.action.type === 'open-editor') {
            const node = (state.S.nodes || []).find((x) => x.id === s.action.nodeId);
            if (node) {
              switchView('configs');
              window.SayebanEditor.open({
                node,
                nodes: state.S.nodes || [],
                hasWarp: Boolean(state.S.settings && state.S.settings.warp && state.S.settings.warp.enabled),
                hasTor: Boolean(state.S.tor && state.S.tor.status === 'running'),
                hasPsiphon: Boolean(state.S.sidecars && state.S.sidecars.psiphon && state.S.sidecars.psiphon.status === 'running'),
                onSave: async (payload, nodeId) => {
                  await api('PUT', `/api/nodes/${nodeId}`, payload);
                  toast(t('common.success'), 'ok');
                  refreshAdvisor();
                  renderConfigs();
                },
              });
            }
            return;
          }
          await api('POST', '/api/advisor/apply', { action: s.action });
          toast(t('common.success'), 'ok');
          await refreshAdvisor();
          renderActiveView();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
  }

  function drawTrafficChart() {
    const canvas = $('#speed-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle gridlines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const pts = state.trafficHistory;
    const maxVal = Math.max(1024 * 10, ...pts.map((p) => Math.max(p.down, p.up)));

    const drawCurve = (key, strokeColor, fillTop, fillBottom) => {
      const coords = pts.map((p, i) => ({
        x: (i / Math.max(1, pts.length - 1)) * w,
        y: h - 10 - ((p[key] / maxVal) * (h - 24)),
      }));
      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 1; i < coords.length; i++) {
        const cx = (coords[i - 1].x + coords[i].x) / 2;
        ctx.bezierCurveTo(cx, coords[i - 1].y, cx, coords[i].y, coords[i].x, coords[i].y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, fillTop);
      grad.addColorStop(1, fillBottom);
      ctx.fillStyle = grad;
      ctx.fill();
    };

    drawCurve('up', '#818cf8', 'rgba(129, 140, 248, 0.24)', 'rgba(129, 140, 248, 0)');
    drawCurve('down', '#2dd4bf', 'rgba(45, 212, 191, 0.30)', 'rgba(45, 212, 191, 0)');
  }

  function confirmDialog({ title = '', message = '', confirmLabel = '', cancelLabel = '', danger = false } = {}) {
    return new Promise((resolve) => {
      const root = $('#modal-root');
      if (!root) { resolve(false); return; }
      const isEn = I18N.getLang() === 'en';
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="confirm-dlg-backdrop">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:440px">
            <div class="modal-head">
              <h3>${esc(title || (isEn ? 'Confirm' : 'تأیید عملیات'))}</h3>
              <button type="button" class="icon-btn" id="confirm-dlg-close">✕</button>
            </div>
            <div class="modal-body">
              <p style="margin:0;line-height:1.7">${esc(message)}</p>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="confirm-dlg-cancel">${esc(cancelLabel || t('common.cancel'))}</button>
                <button type="button" class="btn ${danger ? 'danger' : 'primary'}" id="confirm-dlg-ok">${esc(confirmLabel || (isEn ? 'Confirm' : 'تأیید'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        root.hidden = true;
        root.innerHTML = '';
        resolve(val);
      };
      $('#confirm-dlg-close', root)?.addEventListener('click', () => done(false));
      $('#confirm-dlg-cancel', root)?.addEventListener('click', () => done(false));
      $('#confirm-dlg-ok', root)?.addEventListener('click', () => done(true));
      $('#confirm-dlg-backdrop', root)?.addEventListener('click', (e) => {
        if (e.target.id === 'confirm-dlg-backdrop') done(false);
      });
    });
  }

  /* ------------------------------ Configs View ----------------------------- */
  function openPasteModal() {
    const root = $('#modal-root');
    if (!root) return;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="paste-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('configs.addLink'))}</h3>
            <button type="button" class="icon-btn" id="paste-close">✕</button>
          </div>
          <div class="modal-body">
            <label class="field">
              <span>VLESS / VMess / Trojan / SS / Hysteria2 / TUIC / WireGuard / Clash YAML / JSON / Base64</span>
              <textarea class="input ltr" id="paste-text" rows="7" placeholder="vless://...&#10;trojan://..."></textarea>
            </label>
            <div class="ed-error" id="paste-err"></div>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="paste-cancel">${esc(t('common.cancel'))}</button>
              <button type="button" class="btn primary" id="paste-submit">${esc(t('configs.addLink'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#paste-close', root)?.addEventListener('click', close);
    $('#paste-cancel', root)?.addEventListener('click', close);
    $('#paste-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'paste-backdrop') close(); });
    $('#paste-submit', root)?.addEventListener('click', async () => {
      const text = ($('#paste-text', root)?.value || '').trim();
      if (!text) return;
      try {
        const res = await api('POST', '/api/import', { text });
        toast(`${fmtNum(res.added)} ${t('subs.configsCount')}`, 'ok');
        close();
        renderConfigs();
      } catch (err) {
        if ($('#paste-err', root)) $('#paste-err', root).textContent = err.message;
      }
    });
  }

  function openQrModal(node) {
    if (window.SayebanQRStudio && typeof window.SayebanQRStudio.openStudio === 'function') {
      const masked = Boolean(state.S && state.S.settings && state.S.settings.securityLock && state.S.settings.securityLock.maskSensitive);
      window.SayebanQRStudio.openStudio(node, {
        copyText,
        toast,
        masked,
        onOpenPack: (ids) => {
          if (window.SayebanV33UI) {
            window.SayebanV33UI.openSayebanPackModal({
              nodes: (state.S && state.S.nodes) || [],
              preselectedIds: ids,
              toast,
              copyText,
              onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
            });
          }
        },
      });
      return;
    }
    const root = $('#modal-root');
    if (!root || !node) return;
    const link = node.raw || JSON.stringify(node.outbound || {});
    const masked = state.S && state.S.settings && state.S.settings.securityLock && state.S.settings.securityLock.maskSensitive;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="qr-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('editor.qrTitle'))}</h3>
            <button type="button" class="icon-btn" id="qr-close">✕</button>
          </div>
          <div class="modal-body" style="text-align:center">
            <div style="font-weight:700;margin-bottom:10px">${esc(node.name)}</div>
            ${window.SayebanQR ? window.SayebanQR.renderSvg(link, 224) : ''}
            <p class="caption" style="margin-top:10px">${esc(t('editor.qrHint'))}</p>
            <textarea class="input ltr" rows="3" readonly style="margin-top:8px">${esc(masked ? '••••••••••••••••' : link)}</textarea>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="qr-copy">${ICONS.copy} ${esc(t('configs.copyLink'))}</button>
              <button type="button" class="btn primary" id="qr-done">${esc(t('common.close'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#qr-close', root)?.addEventListener('click', close);
    $('#qr-done', root)?.addEventListener('click', close);
    $('#qr-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'qr-backdrop') close(); });
    $('#qr-copy', root)?.addEventListener('click', () => copyText(link));
  }

  function renderConfigs() {
    const root = $('#configs-root');
    if (!root || !state.S) return;
    const nowTs = Date.now();
    if (!state.hourlyStabilityLoading && (!state.hourlyStabilityAt || nowTs - state.hourlyStabilityAt > 60000)) {
      state.hourlyStabilityLoading = true;
      api('GET', '/api/v3/stability/hourly').then((d) => {
        state.hourlyStability = (d && d.stats) || {};
        state.hourlyStabilityAt = Date.now();
        if (d && d.stats && Object.keys(d.stats).length && root && !root.hidden && root.offsetParent !== null) {
          renderConfigs();
        }
      }).catch(() => {}).finally(() => {
        state.hourlyStabilityLoading = false;
      });
    }
    const lang = I18N.getLang();
    const S = state.S;
    const allNodes = S.nodes || [];
    const results = S.results || {};
    const engDelays = (S.engine && S.engine.delays) || {};
    const hasWarp = Boolean(S.settings && S.settings.warp && S.settings.warp.enabled && (S.settings.warp.hasPrivateKey || S.settings.warp.privateKey));
    const hasTor = Boolean(S.tor && S.tor.status === 'running');
    const hasPsiphon = Boolean(S.sidecars && S.sidecars.psiphon && S.sidecars.psiphon.status === 'running');
    const q = state.configFilter.query.trim().toLowerCase();

    const subs = S.subscriptions || [];
    const subNameMap = new Map();
    subs.forEach((s) => subNameMap.set(s.id, s.name || s.id));
    const builtinGroupLabels = {
      'mahsang-free': lang === 'en' ? 'MahsaNG Free' : 'MahsaNG رایگان',
      'free-community': lang === 'en' ? 'Free Community' : 'رایگان عمومی',
      vpngate: 'VPNGate',
      'outline-ssconf': 'Outline / SSConf',
    };
    const groupCounts = new Map();
    let manualCount = 0;
    allNodes.forEach((n) => {
      const sid = n.subscriptionId || '';
      if (!sid) {
        manualCount += 1;
      } else {
        groupCounts.set(sid, (groupCounts.get(sid) || 0) + 1);
      }
    });
    const subGroups = [{ id: 'all', label: lang === 'en' ? 'All' : 'همه', count: allNodes.length, kind: 'all' }];
    subs.forEach((s) => {
      subGroups.push({
        id: s.id,
        label: s.name || builtinGroupLabels[s.id] || s.id,
        count: groupCounts.get(s.id) || 0,
        kind: 'sub',
        sub: s,
      });
    });
    for (const [sid, cnt] of groupCounts.entries()) {
      if (!subNameMap.has(sid)) {
        subGroups.push({
          id: sid,
          label: builtinGroupLabels[sid] || sid,
          count: cnt,
          kind: 'builtin',
        });
      }
    }
    if (manualCount > 0 || subs.length > 0) {
      subGroups.push({ id: '__manual__', label: lang === 'en' ? 'Manual' : 'دستی', count: manualCount, kind: 'manual' });
    }
    const activeGroupId = subGroups.some((g) => g.id === state.configFilter.subscription)
      ? state.configFilter.subscription
      : 'all';
    if (activeGroupId !== state.configFilter.subscription) state.configFilter.subscription = activeGroupId;
    const activeGroup = subGroups.find((g) => g.id === activeGroupId) || subGroups[0];
    const groupNodes = allNodes.filter((n) => {
      if (activeGroupId === 'all') return true;
      if (activeGroupId === '__manual__') return !n.subscriptionId;
      return n.subscriptionId === activeGroupId;
    });

    const filtered = groupNodes.filter((n) => {
      if (state.configFilter.pinnedOnly && !n.pinned) return false;
      if (state.configFilter.protocol && n.protocol !== state.configFilter.protocol) return false;
      if (q) {
        const hay = `${n.name} ${n.host} ${n.protocol} ${(n.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const getDelay = (n) => {
      const r = results[n.id] || {};
      return engDelays[n.id] || r.realDelay || r.tcp || 999999;
    };
    const getSpeedMbps = (n) => {
      const r = results[n.id] || {};
      if (r.download != null && Number.isFinite(Number(r.download)) && Number(r.download) > 0) {
        return Math.round((Number(r.download) / 1e6) * 10) / 10;
      }
      if (r.speed && r.speed.downMbps != null && Number.isFinite(Number(r.speed.downMbps))) {
        return Number(r.speed.downMbps);
      }
      return -1;
    };

    filtered.sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (state.configFilter.sort === 'speed') {
        const sDiff = getSpeedMbps(b) - getSpeedMbps(a);
        if (sDiff !== 0) return sDiff;
      }
      if (state.configFilter.sort === 'ping' || state.configFilter.sort === 'pinned') {
        const d = getDelay(a) - getDelay(b);
        if (d !== 0) return d;
      }
      return String(a.name).localeCompare(String(b.name));
    });

    const pinnedList = filtered.filter((n) => n.pinned);
    const otherList = filtered.filter((n) => !n.pinned);
    const protocols = Array.from(new Set(groupNodes.map((n) => n.protocol).filter(Boolean)));
    const selCount = state.selectedNodes.size;

    const circuitBreakers = (S.engine && S.engine.circuitBreakers) || {};
    const warpDetourId = (S.settings && S.settings.warp && S.settings.warp.detourNodeId) || '';

    const activeCoreId = (S.coreState && (S.coreState.runningCore || S.coreState.selectedCore)) || (S.settings && S.settings.coreType) || 'sing-box';
    const activeCoreFeat = getCoreFeatureSupport(activeCoreId);
    const activeJob = state.job && !state.jobBannerDismissed ? state.job : null;
    const renderJobBannerHtml = () => {
      if (!activeJob) return '';
      const total = Math.max(0, Number(activeJob.total || 0));
      const done = Math.max(0, Number(activeJob.done || 0));
      const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
      const typeLabel = activeJob.type === 'speed'
        ? (lang === 'en' ? 'Speed Test (Mbps)' : 'تست سرعت دانلود (Mbps)')
        : (activeJob.type === 'tcp'
          ? (lang === 'en' ? 'TCP Ping Test' : 'تست پینگ TCP')
          : (activeJob.type === 'real' ? (lang === 'en' ? 'Real Delay Test' : 'تست تاخیر واقعی') : (lang === 'en' ? 'Full Test' : 'تست کامل')));
      if (activeJob.running) {
        return `
          <div class="test-progress-banner">
            <div class="tpb-row">
              <strong class="tpb-title">${ICONS.activity || ICONS.zap} <span>${esc(typeLabel)} — ${fmtNum(done)} / ${fmtNum(total)} (${fmtNum(pct)}%)</span></strong>
              <button type="button" class="btn ghost small" id="cfg-job-cancel">${esc(lang === 'en' ? 'Stop' : 'توقف')}</button>
            </div>
            <div class="tpb-track"><div class="tpb-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      }
      if (!activeJob.finishedAt) return '';
      const testedIds = Array.isArray(activeJob.ids) && activeJob.ids.length
        ? activeJob.ids
        : (activeJob.results ? Object.keys(activeJob.results) : []);
      if (activeJob.type === 'speed' || activeJob.type === 'full') {
        const nodeMap = new Map(allNodes.map((x) => [x.id, x]));
        let okCnt = 0;
        let errCnt = 0;
        let bestNode = null;
        let bestMbps = 0;
        let lastErr = '';
        testedIds.forEach((id) => {
          const nd = nodeMap.get(id);
          if (!nd) return;
          const sp = getSpeedMbps(nd);
          const jr = (activeJob.results && activeJob.results[id]) || {};
          const rr = results[id] || {};
          const spErr = jr.speedError || rr.speedError || jr.error || '';
          if (sp > 0) {
            okCnt += 1;
            if (sp > bestMbps) { bestMbps = sp; bestNode = nd; }
          } else {
            errCnt += 1;
            if (!lastErr && spErr) lastErr = spErr;
          }
        });
        const looksMissingBin = /موتور|باینری|not found|ENOENT|نصب نیست/i.test(lastErr || '');
        const summary = okCnt > 0
          ? (lang === 'en'
            ? `Speed test done: ${okCnt} succeeded${errCnt ? `, ${errCnt} failed` : ''}${bestNode ? ` · Fastest: ${bestNode.name} (${bestMbps} Mbps)` : ''}`
            : `تست سرعت پایان یافت: ${fmtNum(okCnt)} موفق${errCnt ? `، ${fmtNum(errCnt)} ناموفق` : ''}${bestNode ? ` · سریع‌ترین: ${bestNode.name} (${fmtNum(bestMbps)} Mbps)` : ''}`)
          : (lang === 'en'
            ? `Speed test finished with 0 results${errCnt ? ` (${errCnt} failed)` : ''}${lastErr ? ` — ${lastErr}` : '. Make sure the engine binary is installed and the server is reachable.'}`
            : `تست سرعت نتیجه‌ای برنگرداند${errCnt ? ` (${fmtNum(errCnt)} ناموفق)` : ''}${lastErr ? ` — ${lastErr}` : '. از نصب بودن باینری موتور و دسترسی‌پذیر بودن سرور مطمئن شوید.'}`);
        return `
          <div class="test-progress-banner is-done">
            <div class="tpb-row" style="flex-wrap:wrap;gap:8px">
              <span>${esc(summary)}</span>
              <div style="display:flex;gap:6px">
                ${looksMissingBin || (!okCnt && errCnt > 0) ? `<button type="button" class="btn ghost small" id="cfg-open-binhub-banner">${esc(lang === 'en' ? 'Open Binary Hub' : 'مرکز دانلود باینری‌ها')}</button>` : ''}
                ${okCnt > 0 ? `<button type="button" class="btn primary small" id="cfg-sort-speed-now">${esc(lang === 'en' ? 'Sort by Speed' : 'مرتب‌سازی بر اساس سرعت')}</button>` : ''}
                <button type="button" class="icon-btn" id="cfg-job-dismiss" aria-label="Dismiss">✕</button>
              </div>
            </div>
          </div>
        `;
      }
      const okTcp = testedIds.filter((id) => {
        const rr = results[id] || {};
        return rr.tcp != null || rr.realDelay != null;
      }).length;
      return `
        <div class="test-progress-banner is-done">
          <div class="tpb-row">
            <span>${esc(lang === 'en' ? `${typeLabel} finished: ${okTcp}/${testedIds.length} reachable.` : `${typeLabel} پایان یافت: ${fmtNum(okTcp)} از ${fmtNum(testedIds.length)} سرور در دسترس.`)}</span>
            <button type="button" class="icon-btn" id="cfg-job-dismiss" aria-label="Dismiss">✕</button>
          </div>
        </div>
      `;
    };

    const nodeCardHtml = (n) => {
      const r = results[n.id] || {};
      const ms = engDelays[n.id] || r.realDelay || r.tcp || null;
      const mbps = getSpeedMbps(n);
      const speedErr = mbps <= 0 && r.speedError ? String(r.speedError) : '';
      const isSelected = S.selected === n.id;
      const isChecked = state.selectedNodes.has(n.id);
      const isWarpHost = warpDetourId === n.id;
      const warpLocked = !activeCoreFeat.warp && !isWarpHost;
      const cb = circuitBreakers[n.id];
      const pingClass = ms == null ? '' : (ms < 220 ? 'is-good' : ms < 550 ? 'is-mid' : 'is-bad');
      const detourName = n.detourNodeId
        ? ({ warp: 'WARP', warp2: 'WARP 2x', tor: 'Tor', psiphon: 'Psiphon', dnstt: 'DNSTT', i2p: 'I2P', icmp: 'ICMP' }[n.detourNodeId] || ((allNodes.find((x) => x.id === n.detourNodeId) || {}).name || n.detourNodeId))
        : '';

      return `
        <div class="node-row ${isSelected ? 'is-selected' : ''} ${isChecked ? 'is-checked' : ''} ${n.pinned ? 'is-pinned' : ''}" data-node-id="${esc(n.id)}">
          <div class="node-main" title="${esc(lang === 'en' ? 'Click to select · Double-click to ping · Ctrl+Click to check' : 'کلیک: انتخاب · دابل‌کلیک: تست پینگ · Ctrl+کلیک: تیک زدن')}">
            <input type="checkbox" class="node-chk" data-chk="${esc(n.id)}" ${isChecked ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--teal)">
            ${flagImg(countryCodeOfNode(n), 22)}
            <span class="proto-tag">${esc(n.protocol)}</span>
            <div class="node-meta">
              <div class="node-title">
                <span>${esc(n.name)}</span>
                ${n.quarantine ? `<span class="badge-warn">${esc(t('configs.quarantinedBadge'))}</span>` : ''}
                ${cb && cb.open ? `<span class="badge-danger" title="${esc(cb.reason || '')}">${esc(t('configs.circuitOpenBadge'))}</span>` : ''}
                ${r.throttled ? `<span class="badge-warn">${esc(t('configs.throttledBadge'))}${r.decayRatio ? ` (${r.decayRatio}%)` : ''}</span>` : ''}
                ${r.googleCheck ? (() => {
                  const gc = r.googleCheck;
                  const cls = gc.verdict === 'ok' ? 'ok' : (gc.verdict === 'partial' ? 'warn' : 'bad');
                  const lbl = gc.verdict === 'ok' ? 'Gemini ✓' : (gc.verdict === 'blocked_403' ? '403' : (gc.verdict === 'geo_blocked' ? 'Geo' : (gc.verdict === 'captcha' ? 'Captcha' : `${gc.okCount}/${gc.total}`)));
                  return `<span class="google-badge ${cls} ltr" title="${esc(gc.summaryFa || '')}">${esc(lbl)}</span>`;
                })() : ''}
                ${n.sybLocked ? `<span class="badge-ok">🔒 ${esc(n.sybAuthor || 'Sayeban')}</span>` : ''}
                ${isWarpHost ? `<span class="badge-ok">☁ ${esc(t('ext.warpChainActive'))}</span>` : ''}
                ${detourName ? `<span class="nav-badge" style="font-size:10px">${esc(t('configs.chainTag'))} ${esc(detourName)}</span>` : ''}
              </div>
              <div class="node-sub">
                <span class="ltr">${esc(n.sybLocked ? '••••••:•••' : `${maskHost(n.host)}:${n.port}`)}</span>
                ${n.outbound && n.outbound.transport ? `<span class="ltr">${esc(n.outbound.transport.type.toUpperCase())}</span>` : ''}
                ${n.outbound && n.outbound.tls && n.outbound.tls.enabled ? `<span class="ltr">${n.outbound.tls.reality ? 'REALITY' : 'TLS'}</span>` : ''}
                ${(() => {
                  const hist = (state.S && state.S.settings && state.S.settings.nodeHistory && state.S.settings.nodeHistory[n.id]) || [];
                  if (!hist.length) return '';
                  const okCount = hist.filter((x) => x && x.ok).length;
                  const score = Math.round((okCount / hist.length) * 100);
                  const pts = hist.slice(-16);
                  const maxMs = Math.max(120, ...pts.map((x) => Number(x && x.ms) || 0));
                  const poly = pts.map((x, i) => {
                    const px = pts.length === 1 ? 28 : Math.round((i / (pts.length - 1)) * 56);
                    const py = (x && x.ok && x.ms) ? Math.max(2, Math.min(16, 16 - Math.round((x.ms / maxMs) * 13))) : 16;
                    return `${px},${py}`;
                  }).join(' ');
                  const col = score >= 80 ? 'var(--green)' : (score >= 50 ? 'var(--amber)' : 'var(--red)');
                  return `<span class="stability-spark ltr" title="24h stability: ${score}% (${hist.length} samples)"><svg class="spark-svg" viewBox="0 0 58 18" aria-hidden="true"><polyline fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" points="${poly}"/></svg>${score}%</span>`;
                })()}
                ${(() => {
                  const byOp = (state.hourlyStability && state.hourlyStability[n.id]) || null;
                  if (!byOp || typeof byOp !== 'object') return '';
                  const cells = [];
                  let hasAny = false;
                  for (let h = 0; h < 24; h += 1) {
                    const hr = String(h);
                    let ok = 0;
                    let total = 0;
                    let latSum = 0;
                    let latCnt = 0;
                    const ops = [];
                    for (const [opName, hoursMap] of Object.entries(byOp)) {
                      const b = hoursMap && hoursMap[hr];
                      if (!b || !b.total) continue;
                      total += b.total;
                      ok += b.ok || 0;
                      if (b.avgLatencyMs) {
                        latSum += b.avgLatencyMs * b.total;
                        latCnt += b.total;
                      }
                      ops.push(opName);
                    }
                    if (total > 0) hasAny = true;
                    const rate = total ? ok / total : null;
                    const cls = rate === null ? 'hm-empty' : (rate >= 0.8 ? 'hm-ok' : (rate >= 0.45 ? 'hm-warn' : 'hm-bad'));
                    const avgMs = latCnt ? `${Math.round(latSum / latCnt)}ms` : '—';
                    const title = total
                      ? `${String(h).padStart(2, '0')}:00 · ${Math.round(rate * 100)}% (${ok}/${total}) · ${avgMs}${ops.length ? ` · ${ops.join(',')}` : ''}`
                      : `${String(h).padStart(2, '0')}:00 · No data`;
                    cells.push(`<i class="hm-cell ${cls}" title="${esc(title)}"></i>`);
                  }
                  if (!hasAny) return '';
                  return `<span class="stability-heatmap ltr" aria-label="24h hourly stability heatmap">${cells.join('')}</span>`;
                })()}
              </div>
            </div>
          </div>
          <div class="node-actions">
            <span class="ping-badge ${pingClass} ltr">${ms ? `${fmtNum(ms)} ms` : '—'}</span>
            ${mbps > 0 ? `<span class="speed-badge ltr">${fmtNum(mbps)} Mbps</span>` : (speedErr ? `<span class="speed-badge is-err" title="${esc(speedErr)}">${esc(lang === 'en' ? 'Speed Err' : 'خطای سرعت')}</span>` : '')}
            ${cb && cb.open ? `<button type="button" class="btn small ghost" data-act="reset-circuit" data-id="${esc(n.id)}">${esc(t('configs.resetCircuit'))}</button>` : ''}
            ${n.quarantine ? `<button type="button" class="btn small ghost" data-act="unquarantine" data-id="${esc(n.id)}">${esc(t('configs.releaseQuarantine'))}</button>` : ''}
            <button type="button" class="btn small ${isSelected ? 'primary' : 'ghost'}" data-act="select" data-id="${esc(n.id)}">
              ${esc(isSelected ? t('configs.selectedNode') : t('configs.connectNode'))}
            </button>
            <button type="button" class="btn small ${isWarpHost ? 'primary' : 'ghost'} ${warpLocked ? 'is-core-disabled' : ''}" data-act="warp-over" data-id="${esc(n.id)}" ${warpLocked ? 'disabled' : ''} aria-pressed="${isWarpHost ? 'true' : 'false'}" title="${esc(warpLocked ? (lang === 'en' ? `WARP chaining is not supported by ${CORE_DISPLAY_SHORT[activeCoreId] || activeCoreId}` : `زنجیره‌سازی WARP در هسته ${CORE_DISPLAY_SHORT[activeCoreId] || activeCoreId} پشتیبانی نمی‌شود`) : (isWarpHost ? (lang === 'en' ? 'Click to disable WARP over this server' : 'برای غیرفعال کردن WARP روی این سرور کلیک کنید') : t('ext.warpChainHint')))}">
              ☁ ${esc(isWarpHost ? (lang === 'en' ? 'WARP Active ✕' : 'WARP فعال ✕') : t('ext.warpChainBtn'))}
            </button>
            <button type="button" class="icon-btn ${n.pinned ? 'is-pinned' : ''}" data-act="pin" data-id="${esc(n.id)}" title="${esc(n.pinned ? t('configs.unpin') : t('configs.pin'))}">${ICONS.pin}</button>
            <button type="button" class="btn small ghost node-more-btn" data-act="more-menu" data-id="${esc(n.id)}" aria-haspopup="menu" aria-expanded="false">
              <span>${esc(lang === 'en' ? 'More' : 'بیشتر')}</span>
              <svg viewBox="0 0 24 24" class="more-caret" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
        </div>
      `;
    };

    root.innerHTML = `
      <div class="sub-group-bar" role="tablist" aria-label="${esc(lang === 'en' ? 'Subscription groups' : 'گروه‌بندی اشتراک‌ها')}">
        ${subGroups.map((g) => `
          <button type="button" role="tab" aria-selected="${activeGroupId === g.id}" class="sub-group-tab ${activeGroupId === g.id ? 'is-active' : ''}" data-sub-group="${esc(g.id)}">
            ${g.kind === 'sub' ? ICONS.rss : g.kind === 'builtin' ? ICONS.globe : g.kind === 'manual' ? ICONS.edit : ICONS.server}
            <span class="sub-group-name">${esc(g.label)}</span>
            <span class="sub-group-count">${fmtNum(g.count)}</span>
          </button>
        `).join('')}
        <button type="button" class="sub-group-tab sub-group-add" id="cfg-mahsang-btn" ${state.busy.mahsang ? 'disabled' : ''}>
          ${ICONS.plus}
          <span class="sub-group-name">${esc(state.busy.mahsang ? (lang === 'en' ? 'Loading...' : 'در حال دریافت...') : (lang === 'en' ? 'MahsaNG Free' : 'افزودن رایگان MahsaNG'))}</span>
        </button>
        <button type="button" class="sub-group-tab sub-group-add" id="cfg-free-feeds-btn">
          ${ICONS.globe}
          <span class="sub-group-name">${esc(lang === 'en' ? 'GitHub Free Feeds' : 'منابع گیت‌هاب (Barry-Far...)')}</span>
        </button>
      </div>

      ${activeGroupId !== 'all' ? `
        <div class="sub-active-bar">
          <div class="sub-active-meta">
            <strong>${esc(activeGroup.label)}</strong>
            <span class="caption">${fmtNum(groupNodes.length)} ${esc(lang === 'en' ? 'servers' : 'سرور')}${activeGroup.sub && activeGroup.sub.updatedAt ? ` · ${esc(lang === 'en' ? 'Updated' : 'آپدیت')}: ${esc(new Date(activeGroup.sub.updatedAt).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fa-IR', { hour: '2-digit', minute: '2-digit' }))}` : ''}</span>
          </div>
          <div class="toolbar-group">
            ${activeGroup.kind === 'sub' ? `<button type="button" class="btn primary small" id="subgrp-update">${ICONS.refresh} ${esc(lang === 'en' ? 'Update Sub' : 'به‌روزرسانی اشتراک')}</button>` : ''}
            ${activeGroup.kind === 'sub' ? `<button type="button" class="btn ghost small" id="subgrp-share">${ICONS.share} ${esc(t('subs.shareBtn'))}</button>` : ''}
            ${activeGroup.id === 'mahsang-free' && activeGroup.kind !== 'sub' ? `<button type="button" class="btn primary small" id="subgrp-mahsang-refresh" ${state.busy.mahsang ? 'disabled' : ''}>${ICONS.refresh} ${esc(lang === 'en' ? 'Refresh MahsaNG' : 'به‌روزرسانی MahsaNG')}</button>` : ''}
            <button type="button" class="btn ghost small" id="subgrp-test-tcp" ${!groupNodes.length ? 'disabled' : ''}>${ICONS.zap} ${esc(lang === 'en' ? 'Test Ping' : 'تست پینگ این دسته')}</button>
            <button type="button" class="btn ghost small" id="subgrp-test-speed" ${!groupNodes.length ? 'disabled' : ''}>${ICONS.activity || ICONS.zap} ${esc(lang === 'en' ? 'Speed Test (Mbps)' : 'تست سرعت (Mbps)')}</button>
            <button type="button" class="btn ghost small" id="subgrp-test-offline" ${(!groupNodes.length || state.busy.offlineTest) ? 'disabled' : ''}>${ICONS.shield} ${esc(lang === 'en' ? 'Offline Test' : 'تست بدون VPN')}</button>
            <button type="button" class="btn ghost small" id="subgrp-select-all" ${!filtered.length ? 'disabled' : ''}>${esc(lang === 'en' ? 'Select All' : 'انتخاب همه')}</button>
            ${activeGroup.kind === 'sub' ? `<button type="button" class="btn ghost small" id="subgrp-prune">${ICONS.trash} ${esc(lang === 'en' ? 'Prune Dead' : 'حذف خراب‌ها')}</button>` : ''}
            ${activeGroup.kind === 'sub' ? `<button type="button" class="btn danger-ghost small" id="subgrp-del">${ICONS.trash} ${esc(lang === 'en' ? 'Delete Sub' : 'حذف اشتراک')}</button>` : ''}
          </div>
        </div>
      ` : ''}

      <div class="toolbar-row">
        <div class="toolbar-group v34-combo-bar">
          <details class="v34-menu">
            <summary class="btn primary small">${ICONS.plus} ${esc(lang === 'en' ? 'Add' : 'افزودن')} ▾</summary>
            <div class="v34-menu-panel">
              <button type="button" class="nmm-item" id="cfg-new-btn">${ICONS.plus} ${esc(t('configs.newConfig'))}</button>
              <button type="button" class="nmm-item" id="cfg-paste-btn">${ICONS.plus} ${esc(t('configs.addLink'))}</button>
              <button type="button" class="nmm-item" id="cfg-qr-scan-btn">${ICONS.qr} ${esc(lang === 'en' ? 'Scan QR Image' : 'اسکن عکس QR')}</button>
              <button type="button" class="nmm-item" id="cfg-slipnet-btn">${ICONS.shield} ${esc(lang === 'en' ? 'SlipNet (DNSTT / NoizDNS / DNS Scan)' : 'SlipNet (DNSTT / NoizDNS / اسکنر DNS)')}</button>
              <button type="button" class="nmm-item" id="cfg-npv-btn">${ICONS.copy} ${esc(lang === 'en' ? 'NPV / NPVT / NPVS' : 'فایل NPV / NPVT')}</button>
              <button type="button" class="nmm-item" id="cfg-wg-btn">${ICONS.shield} ${esc(lang === 'en' ? 'WireGuard .conf' : 'وایرگارد .conf')}</button>
              <button type="button" class="nmm-item" id="cfg-syb-btn">${ICONS.shield} ${esc(lang === 'en' ? 'Sayeban Pack .syb' : 'بسته انحصاری .syb')}</button>
            </div>
          </details>

          <details class="v34-menu">
            <summary class="btn ghost small">${ICONS.zap} ${esc(lang === 'en' ? 'Tests' : 'تست‌ها')} ▾</summary>
            <div class="v34-menu-panel">
              <button type="button" class="nmm-item" id="cfg-test-tcp">${ICONS.zap} ${esc(t('configs.testAllTcp'))}</button>
              <button type="button" class="nmm-item" id="cfg-test-speed" ${!filtered.length ? 'disabled' : ''}>${ICONS.activity} ${esc(lang === 'en' ? 'Speed Test (Mbps)' : 'تست سرعت (Mbps)')}</button>
              <button type="button" class="nmm-item" id="cfg-test-offline" ${state.busy.offlineTest ? 'disabled' : ''}>${ICONS.shield} ${esc(lang === 'en' ? 'Offline Test (No VPN)' : 'تست بدون VPN')}</button>
              <button type="button" class="nmm-item" id="cfg-check-google" ${state.busy.googleCheck ? 'disabled' : ''}>${ICONS.globe} ${esc(state.busy.googleCheck ? (lang === 'en' ? 'Checking...' : 'در حال بررسی...') : (lang === 'en' ? 'Google/Gemini 403' : 'تست گوگل/جمینای 403'))}</button>
              <button type="button" class="nmm-item" id="cfg-rescue-btn">${ICONS.shield} ${esc(lang === 'en' ? 'Comprehensive Rescue Test' : 'تست همه‌جانبه و نجات اتصال')}</button>
              <button type="button" class="nmm-item" id="cfg-cdn-scan">${ICONS.globe} ${esc(t('configs.cleanIpBtn'))}</button>
            </div>
          </details>

          <details class="v34-menu">
            <summary class="btn ghost small">${ICONS.sliders} ${esc(lang === 'en' ? 'Manage / Delete' : 'مدیریت و حذف')} ▾</summary>
            <div class="v34-menu-panel">
              <button type="button" class="nmm-item" id="cfg-rotate-ip" ${state.busy.rotateIp ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('configs.rotateIpBtn'))}</button>
              <button type="button" class="nmm-item" id="cfg-chain-topo-btn">${ICONS.shield} ${esc(lang === 'en' ? 'Chain Topology Builder' : 'توپولوژی گرافیکی زنجیره')}</button>
              <button type="button" class="nmm-item" id="cfg-hourly-btn">${ICONS.activity} ${esc(lang === 'en' ? '24h Stability Compare' : 'مقایسه ۲۴ ساعته سرورها')}</button>
              <button type="button" class="nmm-item" id="cfg-feed-sched-btn">${ICONS.refresh} ${esc(lang === 'en' ? 'Auto-Refresh & Prune' : 'زمان‌بندی خودکار منابع رایگان')}</button>
              <button type="button" class="nmm-item" id="cfg-ext-cores-btn">${ICONS.download} ${esc(lang === 'en' ? 'Binaries & Helper Cores' : 'مرکز دانلود هسته‌ها و ابزارها')}</button>
              <button type="button" class="nmm-item" id="cfg-export">${ICONS.copy} ${esc(t('configs.exportAll'))}</button>
              <button type="button" class="nmm-item" id="cfg-node-audit">${ICONS.shield} ${esc(lang === 'en' ? 'Server Health & Audit' : 'ممیزی سلامت و سازگاری')}</button>
              <button type="button" class="nmm-item" id="cfg-dedupe">${ICONS.refresh} ${esc(t('configs.dedupe'))}</button>
              <button type="button" class="nmm-item is-danger" id="cfg-prune-dead">${ICONS.trash} ${esc(t('configs.pruneDead'))}</button>
              <button type="button" class="nmm-item is-danger" id="cfg-delete-all">${ICONS.trash} ${esc(lang === 'en' ? 'Delete ALL Configs…' : 'حذف یکجای همه کانفیگ‌ها…')}</button>
            </div>
          </details>
        </div>
        <div class="toolbar-group" style="flex:1;min-width:260px">
          <div class="search-box">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
            <input type="search" class="input" id="cfg-search" value="${esc(state.configFilter.query)}" placeholder="${esc(t('configs.searchPlaceholder'))}">
          </div>
          <select class="input select-compact" id="cfg-proto">
            <option value="">${esc(t('configs.allProtocols'))}</option>
            ${protocols.map((pr) => `<option value="${esc(pr)}" ${state.configFilter.protocol === pr ? 'selected' : ''}>${esc(pr.toUpperCase())}</option>`).join('')}
          </select>
          <select class="input select-compact" id="cfg-sort">
            <option value="pinned" ${state.configFilter.sort === 'pinned' ? 'selected' : ''}>${esc(t('configs.sortPinned'))}</option>
            <option value="ping" ${state.configFilter.sort === 'ping' ? 'selected' : ''}>${esc(t('configs.sortPing'))}</option>
            <option value="speed" ${state.configFilter.sort === 'speed' ? 'selected' : ''}>${esc(lang === 'en' ? 'Download Speed (Mbps)' : 'سرعت دانلود (Mbps)')}</option>
            <option value="name" ${state.configFilter.sort === 'name' ? 'selected' : ''}>${esc(t('configs.sortName'))}</option>
          </select>
          <button type="button" class="btn small ${state.configFilter.pinnedOnly ? 'primary' : 'ghost'}" id="cfg-pinned-only">${ICONS.pin} ${esc(t('configs.pinnedOnly'))}</button>
        </div>
      </div>

      ${renderJobBannerHtml()}

      ${selCount ? `
        <div class="bulk-bar">
          <strong>${fmtNum(selCount)} ${esc(t('configs.bulkSelected'))}</strong>
          <div class="toolbar-group">
            <button type="button" class="btn small primary" id="bulk-ping">${ICONS.zap} ${esc(lang === 'en' ? 'Ping Selected' : 'پینگ انتخاب‌شده‌ها')}</button>
            <button type="button" class="btn small ghost" id="bulk-speed">${ICONS.zap} ${esc(lang === 'en' ? 'Speed Test' : 'تست سرعت')}</button>
            <button type="button" class="btn small ghost" id="bulk-pin">${ICONS.pin} ${esc(t('configs.bulkPin'))}</button>
            <button type="button" class="btn small ghost" id="bulk-unpin">${esc(t('configs.bulkUnpin'))}</button>
            <button type="button" class="btn small danger-ghost" id="bulk-del">${ICONS.trash} ${esc(t('configs.bulkDelete'))}</button>
            <button type="button" class="btn small ghost" id="bulk-invert">${esc(lang === 'en' ? 'Invert' : 'معکوس')}</button>
            <button type="button" class="btn small ghost" id="bulk-clear">${esc(t('configs.bulkClearSel'))}</button>
          </div>
        </div>
      ` : ''}

      ${filtered.length === 0 ? `
        <div class="empty-box">
          <h3>${esc(t('configs.emptyTitle'))}</h3>
          <p class="caption">${esc(t('configs.emptyDesc'))}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn primary small" id="empty-new">${esc(t('configs.newConfig'))}</button>
            <button type="button" class="btn ghost small" id="empty-paste">${esc(t('configs.addLink'))}</button>
            <button type="button" class="btn ghost small" id="empty-mahsang">${ICONS.globe} ${esc(lang === 'en' ? 'Add MahsaNG Free' : 'افزودن کانفیگ رایگان MahsaNG')}</button>
          </div>
        </div>
      ` : (() => {
        const pageLimit = state.configFilter.limit || 100;
        const visiblePinned = pinnedList.slice(0, pageLimit);
        const remLimit = Math.max(0, pageLimit - visiblePinned.length);
        const visibleOther = otherList.slice(0, remLimit);
        const totalShown = visiblePinned.length + visibleOther.length;
        const hasMore = filtered.length > totalShown;
        return `
          ${visiblePinned.length ? `<div class="section-heading">${ICONS.pin} ${esc(t('configs.pinnedSection'))} (${fmtNum(pinnedList.length)})</div><div class="node-list">${visiblePinned.map(nodeCardHtml).join('')}</div>` : ''}
          ${visibleOther.length ? `<div class="section-heading" style="color:var(--text-dim)">${esc(t('configs.otherSection'))} (${fmtNum(otherList.length)}${hasMore ? ` · ${esc(lang === 'en' ? `showing ${totalShown} of ${filtered.length}` : `نمایش ${fmtNum(totalShown)} از ${fmtNum(filtered.length)}`)}` : ''})</div><div class="node-list">${visibleOther.map(nodeCardHtml).join('')}</div>` : ''}
          ${hasMore ? `
            <div style="display:flex;justify-content:center;gap:10px;padding:14px 0;flex-wrap:wrap">
              <button type="button" class="btn primary small" id="cfg-load-more">${esc(lang === 'en' ? `Show Next 100 (${filtered.length - totalShown} remaining)` : `نمایش ۱۰۰ مورد بعدی (${fmtNum(filtered.length - totalShown)} باقی‌مانده)`)}</button>
              ${filtered.length <= 2000 ? `<button type="button" class="btn ghost small" id="cfg-load-all">${esc(lang === 'en' ? `Show All (${filtered.length})` : `نمایش همه (${fmtNum(filtered.length)})`)}</button>` : `<span class="caption" style="align-self:center">${esc(lang === 'en' ? 'Large list detected — windowed mode keeps UI fast.' : 'لیست بزرگ تشخیص داده شد — نمایش صفحه‌ای برای جلوگیری از کندی فعال است.')}</span>`}
            </div>
          ` : ''}
        `;
      })()}
    `;

    const openEditorFor = (node = null) => {
      window.SayebanEditor.open({
        node,
        nodes: allNodes,
        hasWarp,
        hasTor,
        hasPsiphon,
        onSave: async (payload, nodeId) => {
          if (nodeId) {
            await api('PUT', `/api/nodes/${nodeId}`, payload);
          } else {
            await api('POST', '/api/nodes', payload);
          }
          toast(t('common.success'), 'ok');
          refreshAdvisor();
          renderConfigs();
        },
      });
    };

    $$('[data-sub-group]', root).forEach((btn) => {
      btn.addEventListener('click', () => {
        state.configFilter.subscription = btn.dataset.subGroup || 'all';
        renderConfigs();
      });
    });
    const importMahsaFromConfigs = () => runMahsaNgImport(false, () => {
      state.configFilter.subscription = 'mahsang-free';
      renderConfigs();
    });
    $('#cfg-mahsang-btn', root)?.addEventListener('click', importMahsaFromConfigs);
    $('#empty-mahsang', root)?.addEventListener('click', importMahsaFromConfigs);
    $('#subgrp-mahsang-refresh', root)?.addEventListener('click', importMahsaFromConfigs);
    $('#cfg-free-feeds-btn', root)?.addEventListener('click', () => {
      if (window.SayebanV34UI && window.SayebanV34UI.openFreeFeedsModal) {
        window.SayebanV34UI.openFreeFeedsModal({
          toast,
          onUpdated: async () => { await refreshStateQuiet(); renderConfigs(); },
        });
      }
    });
    $('#cfg-chain-topo-btn', root)?.addEventListener('click', () => {
      if (window.SayebanV34UI && window.SayebanV34UI.openChainTopologyModal) {
        window.SayebanV34UI.openChainTopologyModal({
          state: state.S,
          toast,
          onChanged: async () => { await refreshStateQuiet(); renderConfigs(); },
        });
      }
    });
    $('#cfg-hourly-btn', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openHourlyHistoryModal?.({ toast });
    });
    $('#cfg-feed-sched-btn', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openFreeFeedScheduleModal?.({
        toast,
        onUpdated: async () => { await refreshStateQuiet(); renderConfigs(); },
      });
    });
    $('#cfg-open-binhub-banner', root)?.addEventListener('click', () => switchView('binaries'));
    $('#cfg-load-more', root)?.addEventListener('click', () => {
      state.configFilter.limit = (state.configFilter.limit || 100) + 100;
      renderConfigs();
    });
    $('#cfg-load-all', root)?.addEventListener('click', () => {
      state.configFilter.limit = filtered.length;
      renderConfigs();
    });
    $('#subgrp-update', root)?.addEventListener('click', async () => {
      if (!activeGroup || activeGroup.kind !== 'sub') return;
      try {
        const res = await api('POST', `/api/subscriptions/${activeGroup.id}/update`, {});
        if (res.state) state.S = res.state;
        const d = res.subscription && res.subscription.lastDiff;
        toast(d ? `+${(d.added || []).length} / -${(d.removed || []).length} / ~${(d.changed || []).length}` : t('common.success'), 'ok');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#subgrp-share', root)?.addEventListener('click', () => {
      if (!activeGroup || activeGroup.kind !== 'sub' || !activeGroup.sub) return;
      openSubShareModal(activeGroup.sub);
    });
    const startSpeedTestFor = async (ids, label) => {
      if (!ids || !ids.length) return;
      try {
        const res = await api('POST', '/api/test/speed', { ids });
        state.jobBannerDismissed = false;
        if (res && res.job) state.job = res.job;
        toast(lang === 'en' ? `Speed test (Mbps) started for ${ids.length} server(s)${label ? ` in "${label}"` : ''}` : `تست سرعت (Mbps) برای ${fmtNum(ids.length)} سرور${label ? ` دسته «${label}»` : ''} شروع شد`, 'ok');
        renderConfigs();
        ensureJobPolling();
      } catch (err) { toast(err.message, 'err'); }
    };
    const startPingTestFor = async (ids, label) => {
      if (!ids || !ids.length) return;
      try {
        const res = await api('POST', '/api/test/tcp', { ids });
        state.jobBannerDismissed = false;
        if (res && res.job) state.job = res.job;
        toast(lang === 'en' ? `Ping test started for ${ids.length} server(s)${label ? ` in "${label}"` : ''}` : `تست پینگ برای ${fmtNum(ids.length)} سرور${label ? ` دسته «${label}»` : ''} شروع شد`, 'ok');
        renderConfigs();
        ensureJobPolling();
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#subgrp-test-tcp', root)?.addEventListener('click', () => startPingTestFor(groupNodes.map((n) => n.id), activeGroup.label));
    $('#subgrp-test-speed', root)?.addEventListener('click', () => startSpeedTestFor(groupNodes.map((n) => n.id), activeGroup.label));
    $('#cfg-test-speed', root)?.addEventListener('click', () => startSpeedTestFor(filtered.map((n) => n.id), activeGroupId !== 'all' ? activeGroup.label : ''));
    $('#cfg-job-cancel', root)?.addEventListener('click', async () => {
      try { await api('POST', '/api/test/cancel', {}); await syncTestJobResults(true); } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-job-dismiss', root)?.addEventListener('click', () => { state.jobBannerDismissed = true; renderConfigs(); });
    $('#cfg-sort-speed-now', root)?.addEventListener('click', () => { state.configFilter.sort = 'speed'; state.jobBannerDismissed = true; renderConfigs(); });
    $('#subgrp-test-offline', root)?.addEventListener('click', async () => {
      if (!groupNodes.length) return;
      state.busy.offlineTest = true;
      renderConfigs();
      const targetList = groupNodes.slice(0, 15);
      let okCount = 0;
      try {
        for (const n of targetList) {
          try {
            const res = await api('POST', `/api/nodes/${n.id}/offline-test`, { realDelay: true });
            if (res && res.result && (res.result.tcp != null || res.result.realDelay != null)) okCount++;
          } catch {}
        }
        toast(lang === 'en' ? `Offline test (${activeGroup.label}): ${okCount}/${targetList.length} reachable` : `تست بدون VPN (${activeGroup.label}): ${fmtNum(okCount)} از ${fmtNum(targetList.length)} سالم`, okCount ? 'ok' : 'info');
      } finally {
        state.busy.offlineTest = false;
        renderConfigs();
      }
    });
    $('#subgrp-select-all', root)?.addEventListener('click', () => {
      const allSelected = filtered.length > 0 && filtered.every((n) => state.selectedNodes.has(n.id));
      filtered.forEach((n) => {
        if (allSelected) state.selectedNodes.delete(n.id);
        else state.selectedNodes.add(n.id);
      });
      renderConfigs();
    });
    $('#subgrp-prune', root)?.addEventListener('click', async () => {
      if (!activeGroup || activeGroup.kind !== 'sub') return;
      try {
        const res = await api('POST', '/api/nodes/prune-dead', { subscriptionId: activeGroup.id, action: 'delete' });
        if (res.state) state.S = res.state;
        toast(`${fmtNum(res.affected || 0)} ${t('configs.pruneResult')}`, res.affected ? 'ok' : 'info');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#subgrp-del', root)?.addEventListener('click', async () => {
      if (!activeGroup || activeGroup.kind !== 'sub') return;
      try {
        await api('DELETE', `/api/subscriptions/${activeGroup.id}`);
        state.configFilter.subscription = 'all';
        toast(t('common.success'), 'ok');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });

    $('#cfg-new-btn', root)?.addEventListener('click', () => openEditorFor(null));
    $('#empty-new', root)?.addEventListener('click', () => openEditorFor(null));
    $('#cfg-paste-btn', root)?.addEventListener('click', openPasteModal);
    $('#empty-paste', root)?.addEventListener('click', openPasteModal);
    $('#cfg-wg-btn', root)?.addEventListener('click', () => {
      if (window.SayebanV33UI) {
        window.SayebanV33UI.openWireGuardModal({
          nodes: allNodes,
          toast,
          copyText,
          onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
        });
      }
    });
    $('#cfg-syb-btn', root)?.addEventListener('click', () => {
      if (window.SayebanV33UI) {
        window.SayebanV33UI.openSayebanPackModal({
          nodes: allNodes,
          preselectedIds: state.selectedNodes.size ? Array.from(state.selectedNodes) : [],
          toast,
          copyText,
          onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
        });
      }
    });
    $('#cfg-qr-scan-btn', root)?.addEventListener('click', () => {
      if (window.SayebanV33UI && window.SayebanV33UI.openQrScannerModal) {
        window.SayebanV33UI.openQrScannerModal({
          toast,
          onDecoded: async (decodedText) => {
            const text = String(decodedText || '').trim();
            if (!text) return;
            if (/^sayeban:\/\/pack\?/i.test(text)) {
              window.SayebanV33UI.openSayebanPackModal({
                nodes: allNodes,
                initialTab: 'import',
                initialContent: text,
                toast,
                copyText,
                onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
              });
              return;
            }
            const res = await api('POST', '/api/import/text', { text });
            toast(lang === 'en' ? `Imported ${res.added || 0} config(s) from QR` : `${fmtNum(res.added || 0)} کانفیگ از تصویر QR اضافه شد`, 'ok');
            renderConfigs();
          },
        });
      }
    });
    $('#cfg-ext-cores-btn', root)?.addEventListener('click', () => {
      switchView('binaries');
    });
    $('#cfg-slipnet-btn', root)?.addEventListener('click', () => {
      window.SayebanV34UI?.openSlipnetModal({
        toast,
        onImported: () => { refreshStateQuiet().then(() => renderConfigs()); },
      });
    });
    $('#cfg-rescue-btn', root)?.addEventListener('click', () => openRescueModalForSelected());
    $$('.v34-menu', root).forEach((d) => {
      d.addEventListener('toggle', () => {
        if (d.open) $$('.v34-menu', root).forEach((other) => { if (other !== d) other.open = false; });
      });
      $$('button', d).forEach((b) => b.addEventListener('click', () => { d.open = false; }));
    });
    $('#cfg-cdn-scan', root)?.addEventListener('click', () => openCdnScanModal(null));
    $('#cfg-rotate-ip', root)?.addEventListener('click', async () => {
      state.busy.rotateIp = true;
      renderConfigs();
      try {
        const res = await api('POST', '/api/clean-ip/rotate', {});
        toast(`${fmtNum((res.rotated || []).length)} · ${t('common.success')}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.rotateIp = false;
        renderConfigs();
      }
    });

    $('#cfg-search', root)?.addEventListener('input', (e) => {
      const val = e.target.value;
      const pos = e.target.selectionStart;
      state.configFilter.query = val;
      state.configFilter.limit = 100;
      clearTimeout(state._cfgSearchTimer);
      state._cfgSearchTimer = setTimeout(() => {
        renderConfigs();
        const el = $('#cfg-search');
        if (el) {
          el.focus();
          if (typeof pos === 'number') el.setSelectionRange(pos, pos);
        }
      }, allNodes.length > 300 ? 180 : 30);
    });
    $('#cfg-proto', root)?.addEventListener('change', (e) => { state.configFilter.protocol = e.target.value; renderConfigs(); });
    $('#cfg-sort', root)?.addEventListener('change', (e) => { state.configFilter.sort = e.target.value; renderConfigs(); });
    $('#cfg-pinned-only', root)?.addEventListener('click', () => { state.configFilter.pinnedOnly = !state.configFilter.pinnedOnly; renderConfigs(); });

    $('#cfg-test-tcp', root)?.addEventListener('click', async () => {
      try {
        const payload = activeGroupId !== 'all' ? { ids: groupNodes.map((n) => n.id) } : {};
        await api('POST', '/api/test/tcp', payload);
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-test-offline', root)?.addEventListener('click', async () => {
      if (!allNodes.length) return;
      state.busy.offlineTest = true;
      renderConfigs();
      const targetList = state.selectedNodes.size
        ? allNodes.filter((n) => state.selectedNodes.has(n.id))
        : filtered.slice(0, 12);
      let okCount = 0;
      try {
        for (const n of targetList) {
          try {
            const res = await api('POST', `/api/nodes/${n.id}/offline-test`, { realDelay: true });
            if (res && res.result && (res.result.tcp != null || res.result.realDelay != null)) okCount++;
          } catch {}
        }
        toast(I18N.getLang() === 'en' ? `Offline test done: ${okCount}/${targetList.length} reachable` : `تست بدون VPN انجام شد: ${fmtNum(okCount)} از ${fmtNum(targetList.length)} سرور در دسترس`, okCount ? 'ok' : 'info');
      } finally {
        state.busy.offlineTest = false;
        renderConfigs();
      }
    });
    $('#cfg-check-google', root)?.addEventListener('click', () => runGoogleAiCheck(''));
    $('#cfg-npv-btn', root)?.addEventListener('click', openNpvModal);
    $('#cfg-node-audit', root)?.addEventListener('click', openNodeAuditModal);
    $('#cfg-dedupe', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/nodes/dedupe', {});
        toast(`${fmtNum(res.removed)} ${t('common.success')}`, 'ok');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-prune-dead', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/nodes/prune-dead', { action: 'delete' });
        toast(`${fmtNum(res.affected || 0)} ${t('configs.pruneResult')}`, res.affected ? 'ok' : 'info');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-delete-all', root)?.addEventListener('click', async () => {
      if (!allNodes.length) return;
      const ok = await confirmDialog({
        title: lang === 'en' ? 'Delete ALL Configs' : 'حذف یکجای همه کانفیگ‌ها',
        message: lang === 'en'
          ? `Are you sure you want to permanently remove all ${allNodes.length} configs?`
          : `آیا مطمئن هستید که می‌خواهید تمام ${fmtNum(allNodes.length)} کانفیگ را به‌صورت یکجا حذف کنید؟`,
        confirmLabel: lang === 'en' ? 'Delete All' : 'بله، همه حذف شوند',
        danger: true,
      });
      if (!ok) return;
      try {
        const res = await api('POST', '/api/nodes/bulk-filter', { scope: 'all', confirmAll: true });
        if (res.state) state.S = res.state;
        state.selectedNodes.clear();
        state.configFilter.limit = 100;
        toast(lang === 'en' ? `Removed ${res.removed} configs` : `${fmtNum(res.removed)} کانفیگ به‌صورت یکجا حذف شد`, 'ok');
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#cfg-export', root)?.addEventListener('click', async () => {
      try {
        const res = await api('GET', '/api/export?format=links');
        copyText(res.content || '');
      } catch (err) { toast(err.message, 'err'); }
    });

    $$('.node-chk', root).forEach((chk) => {
      chk.addEventListener('click', (e) => e.stopPropagation());
      chk.addEventListener('change', () => {
        const id = chk.dataset.chk;
        if (chk.checked) state.selectedNodes.add(id);
        else state.selectedNodes.delete(id);
        renderConfigs();
      });
    });

    // v2rayNG-style click-to-select, Ctrl/Shift+Click to multi-check, double-click to ping
    $$('.node-row .node-main', root).forEach((el) => {
      el.addEventListener('click', async (e) => {
        if (e.target.closest('input, button, a')) return;
        const row = el.closest('.node-row');
        const id = row && row.dataset.nodeId;
        if (!id) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          if (state.selectedNodes.has(id)) state.selectedNodes.delete(id);
          else state.selectedNodes.add(id);
          renderConfigs();
          return;
        }
        if (S.selected === id) return;
        try {
          await api('POST', '/api/select', { id });
          renderConfigs();
        } catch (err) { toast(err.message, 'err'); }
      });
      el.addEventListener('dblclick', async (e) => {
        if (e.target.closest('input, button, a')) return;
        const row = el.closest('.node-row');
        const id = row && row.dataset.nodeId;
        if (!id) return;
        await startPingTestFor([id], '');
      });
    });

    $('#bulk-ping', root)?.addEventListener('click', () => startPingTestFor(Array.from(state.selectedNodes), ''));
    $('#bulk-speed', root)?.addEventListener('click', () => startSpeedTestFor(Array.from(state.selectedNodes), ''));
    $('#bulk-invert', root)?.addEventListener('click', () => {
      filtered.forEach((n) => {
        if (state.selectedNodes.has(n.id)) state.selectedNodes.delete(n.id);
        else state.selectedNodes.add(n.id);
      });
      renderConfigs();
    });
    $('#bulk-pin', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'pin', value: true });
      renderConfigs();
    });
    $('#bulk-unpin', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'pin', value: false });
      renderConfigs();
    });
    $('#bulk-del', root)?.addEventListener('click', async () => {
      await api('POST', '/api/nodes/bulk', { ids: Array.from(state.selectedNodes), action: 'delete' });
      state.selectedNodes.clear();
      renderConfigs();
    });
    $('#bulk-clear', root)?.addEventListener('click', () => { state.selectedNodes.clear(); renderConfigs(); });

    const closeActiveMoreMenu = () => {
      document.querySelectorAll('.node-more-menu').forEach((m) => m.remove());
      root.querySelectorAll('.node-more-btn[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    };

    const runNodeAction = async (act, node) => {
      if (!node) return;
      const id = String(node.id);
      const encId = encodeURIComponent(id);
      try {
        if (act === 'select') {
          await api('POST', '/api/select', { id });
          renderConfigs();
        } else if (act === 'warp-over') {
          const enableChain = warpDetourId !== id;
          await api('POST', '/api/warp/chain', { nodeId: id, enabled: enableChain, selectWarp: enableChain });
          toast(
            enableChain
              ? (lang === 'en' ? 'WARP chained over this server' : 'زنجیره‌سازی WARP روی این سرور فعال شد')
              : (lang === 'en' ? 'WARP chain disabled' : 'زنجیره‌سازی WARP غیرفعال شد'),
            'ok'
          );
          renderConfigs();
        } else if (act === 'pin') {
          await api('PUT', `/api/nodes/${encId}/meta`, { pinned: !node.pinned });
          renderConfigs();
        } else if (act === 'unquarantine') {
          await api('PUT', `/api/nodes/${encId}/meta`, { quarantine: false });
          refreshAdvisor();
          renderConfigs();
        } else if (act === 'reset-circuit') {
          await api('POST', '/api/engine/circuit-reset', { nodeId: id });
          toast(t('common.success'), 'ok');
          renderConfigs();
        } else if (act === 'fp-audit') {
          const res = await api('GET', `/api/nodes/${encId}/fingerprint-audit`);
          openFingerprintAuditModal(node, res.audit);
        } else if (act === 'adapt-tls') {
          openAdaptTlsModal(node);
        } else if (act === 'spa') {
          openSpaModal(node);
        } else if (act === 'edit') {
          openEditorFor(node);
        } else if (act === 'wg-export') {
          if (window.SayebanV33UI) {
            window.SayebanV33UI.openWireGuardModal({
              nodes: allNodes,
              targetNode: node,
              toast,
              copyText,
              onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
            });
          }
        } else if (act === 'cdn') {
          openCdnScanModal(node);
        } else if (act === 'qr') {
          openQrModal(node);
        } else if (act === 'syb-pack') {
          if (window.SayebanV33UI) {
            window.SayebanV33UI.openSayebanPackModal({
              nodes: allNodes,
              preselectedIds: [id],
              toast,
              copyText,
              onChanged: (st) => { if (st) state.S = st; renderConfigs(); },
            });
          }
        } else if (act === 'copy') {
          if (node.sybLocked) {
            toast(lang === 'en' ? 'This exclusive Sayeban config is locked.' : 'این کانفیگ انحصاری سایه‌بان قفل شده و لینک آن نمایش داده نمی‌شود.', 'info');
          } else {
            copyText(node.raw || JSON.stringify(node.outbound));
          }
        } else if (act === 'offline-test') {
          toast(lang === 'en' ? `Testing ${node.name} without VPN...` : `در حال تست بدون VPN برای «${node.name}»...`, 'info');
          const res = await api('POST', `/api/nodes/${encId}/offline-test`, { realDelay: true });
          const r = (res && res.result) || {};
          const parts = [];
          if (r.tcp != null) parts.push(`TCP: ${fmtNum(r.tcp)}ms`);
          if (r.tls != null) parts.push(`TLS: ${fmtNum(r.tls)}ms`);
          if (r.realDelay != null) parts.push(`Delay (${r.core || 'core'}): ${fmtNum(r.realDelay)}ms`);
          if (!parts.length && r.error) parts.push(r.error);
          toast(`${node.name} — ${parts.join(' · ') || 'No response'}`, r.ok || r.tcp != null ? 'ok' : 'err');
          renderConfigs();
        } else if (act === 'check-google') {
          await runGoogleAiCheck(id);
        } else if (act === 'ping') {
          await api('POST', '/api/test/tcp', { ids: [id] });
          renderConfigs();
        } else if (act === 'del') {
          await api('DELETE', `/api/nodes/${encId}`);
          state.selectedNodes.delete(id);
          renderConfigs();
        }
      } catch (err) {
        toast(err.message, 'err');
      }
    };

    const openNodeMoreMenu = (btn, node) => {
      const wasOpen = btn.getAttribute('aria-expanded') === 'true';
      closeActiveMoreMenu();
      if (wasOpen) return;
      btn.setAttribute('aria-expanded', 'true');
      const isWg = node.protocol === 'wireguard' || (node.outbound && node.outbound.type === 'wireguard');
      const menu = document.createElement('div');
      menu.className = 'node-more-menu';
      menu.setAttribute('role', 'menu');
      menu.innerHTML = `
        <div class="nmm-group-label">${esc(lang === 'en' ? 'Diagnostics' : 'تست و عیب‌یابی')}</div>
        <button type="button" class="nmm-item" role="menuitem" data-mact="offline-test">${ICONS.activity || ICONS.zap}<span>${esc(lang === 'en' ? 'Offline Test (No VPN)' : 'تست بدون VPN')}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="ping">${ICONS.refresh}<span>${esc(lang === 'en' ? 'TCP Ping Test' : 'تست پینگ TCP')}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="check-google"><span class="nmm-glyph">G</span><span>${esc(lang === 'en' ? 'Google / Gemini 403' : 'تست گوگل و جمینای 403')}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="fp-audit">${ICONS.shield}<span>Fingerprint Drift Guard</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="cdn">${ICONS.zap}<span>${esc(t('configs.cleanIpBtn'))}</span></button>
        <div class="nmm-sep"></div>
        <div class="nmm-group-label">${esc(lang === 'en' ? 'Edit & Advanced' : 'ویرایش و پیشرفته')}</div>
        <button type="button" class="nmm-item" role="menuitem" data-mact="edit">${ICONS.edit}<span>${esc(t('configs.editFull'))}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="adapt-tls">${ICONS.route}<span>${esc(t('configs.adaptTlsBtn'))}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="spa">${ICONS.extensions}<span>${esc(t('configs.spaBtn'))}</span></button>
        ${isWg ? `<button type="button" class="nmm-item" role="menuitem" data-mact="wg-export">${ICONS.shield}<span>${esc(lang === 'en' ? 'Export WireGuard .conf' : 'خروجی وایرگارد .conf')}</span></button>` : ''}
        <div class="nmm-sep"></div>
        <div class="nmm-group-label">${esc(lang === 'en' ? 'Share' : 'اشتراک‌گذاری')}</div>
        <button type="button" class="nmm-item" role="menuitem" data-mact="qr">${ICONS.qr}<span>${esc(lang === 'en' ? 'Branded QR Studio' : 'کارت QR برند سایه‌بان')}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="copy">${ICONS.copy}<span>${esc(t('configs.copyLink'))}</span></button>
        <button type="button" class="nmm-item" role="menuitem" data-mact="syb-pack">${ICONS.shield}<span>${esc(lang === 'en' ? 'Lock as .syb Pack' : 'قفل و ساخت بسته .syb')}</span></button>
        <div class="nmm-sep"></div>
        <button type="button" class="nmm-item is-danger" role="menuitem" data-mact="del">${ICONS.trash}<span>${esc(t('configs.deleteOne'))}</span></button>
      `;
      document.body.appendChild(menu);

      const rect = btn.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const isRtl = document.documentElement.dir === 'rtl';
      let left = isRtl ? rect.left : (rect.right - menuRect.width);
      left = Math.max(10, Math.min(window.innerWidth - menuRect.width - 10, left));
      let top = rect.bottom + 6;
      if (top + menuRect.height > window.innerHeight - 10) {
        top = Math.max(10, rect.top - menuRect.height - 6);
      }
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;

      menu.querySelectorAll('[data-mact]').forEach((item) => {
        item.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const mact = item.dataset.mact;
          closeActiveMoreMenu();
          await runNodeAction(mact, node);
        });
      });

      const onOutside = (ev) => {
        if (!menu.contains(ev.target) && !btn.contains(ev.target)) {
          closeActiveMoreMenu();
          cleanup();
        }
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') {
          closeActiveMoreMenu();
          cleanup();
        }
      };
      const onScroll = () => {
        closeActiveMoreMenu();
        cleanup();
      };
      const cleanup = () => {
        document.removeEventListener('click', onOutside, true);
        document.removeEventListener('keydown', onKey, true);
        window.removeEventListener('scroll', onScroll, true);
      };
      setTimeout(() => {
        document.addEventListener('click', onOutside, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('scroll', onScroll, true);
      }, 0);
    };

    $$('[data-act]', root).forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const act = btn.dataset.act;
        const id = btn.dataset.id;
        const node = allNodes.find((x) => x && String(x.id) === String(id));
        if (!node) return;
        if (act === 'more-menu') {
          e.stopPropagation();
          openNodeMoreMenu(btn, node);
          return;
        }
        await runNodeAction(act, node);
      });
    });
  }

  function openSpaModal(node) {
    const root = $('#modal-root');
    if (!root || !node) return;
    const spa = node.spa || { enabled: false, mode: 'spa', secret: '', knockPort: 62201, sequencePorts: '10001,10002,10003', delayMs: 60 };
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="spa-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('configs.spaTitle'))} — ${esc(node.name)}</h3>
            <button type="button" class="icon-btn" id="spa-close">✕</button>
          </div>
          <div class="modal-body">
            <label class="check-row"><input type="checkbox" id="spa-en" ${spa.enabled ? 'checked' : ''}><span>${esc(t('configs.spaEnable'))}</span></label>
            <div class="ed-grid">
              <label class="field">
                <span>${esc(t('configs.spaMode'))}</span>
                <select class="input" id="spa-mode">
                  <option value="spa" ${spa.mode !== 'sequence' ? 'selected' : ''}>UDP HMAC-SHA256 SPA</option>
                  <option value="sequence" ${spa.mode === 'sequence' ? 'selected' : ''}>TCP Port Sequence</option>
                </select>
              </label>
              <label class="field">
                <span>${esc(t('configs.spaKnockPort'))}</span>
                <input class="input ltr" type="number" id="spa-port" value="${esc(spa.knockPort || 62201)}">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('configs.spaSecret'))}</span>
                <input class="input ltr" type="password" id="spa-secret" value="${esc(spa.secret || '')}" placeholder="shared-secret">
              </label>
              <label class="field ed-span2">
                <span>${esc(t('configs.spaSeqPorts'))}</span>
                <input class="input ltr" id="spa-seq" value="${esc(spa.sequencePorts || '10001,10002,10003')}">
              </label>
            </div>
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="spa-cancel">${esc(t('common.cancel'))}</button>
              <button type="button" class="btn ghost" id="spa-test-btn">${esc(t('configs.spaTest'))}</button>
              <button type="button" class="btn primary" id="spa-save-btn">${esc(t('common.save'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    const collect = () => ({
      enabled: $('#spa-en', root).checked,
      mode: $('#spa-mode', root).value,
      knockPort: Number($('#spa-port', root).value || 62201),
      secret: $('#spa-secret', root).value,
      sequencePorts: $('#spa-seq', root).value.trim(),
      delayMs: 60,
    });
    $('#spa-close', root)?.addEventListener('click', close);
    $('#spa-cancel', root)?.addEventListener('click', close);
    $('#spa-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'spa-backdrop') close(); });
    $('#spa-save-btn', root)?.addEventListener('click', async () => {
      try {
        await api('PUT', `/api/nodes/${node.id}/meta`, { spa: collect() });
        toast(t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#spa-test-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', `/api/nodes/${node.id}/spa-knock`, { spa: collect() });
        toast(res.knock && res.knock.sent ? `Knock sent (${res.knock.mode})` : t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  function openAntiDpiV43Modal() {
    const root = $('#modal-root');
    if (!root || !state.S) return;
    const en = I18N.getLang() === 'en';
    const settings = (state.S && state.S.settings) || {};
    const nodes = Array.isArray(state.S && state.S.nodes) ? state.S.nodes : [];
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="ad43-backdrop">
        <div class="modal-card modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('antiDpi43.title') || (en ? 'Anti-DPI Pro Controls (v4.3)' : 'کنترل‌های پیشرفته ضد DPI (نسخه ۴.۳)'))}</h3>
            <button type="button" class="icon-btn" id="ad43-close">✕</button>
          </div>
          <div class="modal-body" style="display:grid;gap:12px">
            <label class="switch-row">
              <span>${esc(t('antiDpi43.utlsRotation') || (en ? 'Dynamic uTLS Fingerprint Rotation' : 'چرخش پویای اثرانگشت uTLS'))}</span>
              <input type="checkbox" id="ad43-utls" ${settings.utlsRotation ? 'checked' : ''} />
            </label>
            <label class="switch-row">
              <span>${esc(t('antiDpi43.dnsPool') || (en ? 'Encrypted DNS Pool (DoH / DoT / DoQ)' : 'استخر DNS رمزنگاری‌شده (DoH / DoT / DoQ)'))}</span>
              <input type="checkbox" id="ad43-dnspool" ${settings.dnsPoolEnabled ? 'checked' : ''} />
            </label>
            <label class="switch-row">
              <span>${esc(t('antiDpi43.blockUdp53') || (en ? 'Block Plaintext UDP/53 DNS Leaks' : 'مسدودسازی نشت DNS روی UDP/53'))}</span>
              <input type="checkbox" id="ad43-udp53" ${settings.blockDnsLeakUdp53 ? 'checked' : ''} />
            </label>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <span>${esc(t('antiDpi43.paddingProfile') || (en ? 'AnyTLS Padding Profile' : 'پروفایل Padding (AnyTLS)'))}</span>
              <select class="input" id="ad43-padding" style="max-width:180px">
                <option value="balanced" ${(settings.paddingProfile || 'balanced') === 'balanced' ? 'selected' : ''}>${esc(en ? 'Balanced' : 'متعادل')}</option>
                <option value="aggressive" ${settings.paddingProfile === 'aggressive' ? 'selected' : ''}>${esc(en ? 'Aggressive' : 'تشدیدشده')}</option>
                <option value="stealth" ${settings.paddingProfile === 'stealth' ? 'selected' : ''}>${esc(en ? 'Stealth' : 'نامحسوس')}</option>
              </select>
            </div>
            <div style="display:flex;gap:8px;justify-content:flex-end">
              <button type="button" class="btn primary small" id="ad43-save">${esc(t('antiDpi43.saveBtn') || (en ? 'Save & Apply' : 'ذخیره و اعمال'))}</button>
            </div>
            <hr style="border:none;border-top:1px solid var(--border-soft);margin:2px 0" />
            <div style="display:grid;gap:8px">
              <strong>${esc(t('antiDpi43.xhttpTitle') || (en ? 'Reality → XHTTP Fallback Generator' : 'ساخت مسیر پشتیبان XHTTP'))}</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <select class="input" id="ad43-xhttp-node" style="flex:1;min-width:180px">
                  ${nodes.filter((n) => n && ['vless', 'vmess', 'trojan'].includes(String(n.protocol || '').toLowerCase())).map((n) => `<option value="${esc(n.id)}" ${state.S.selected === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
                </select>
                <input class="input ltr" id="ad43-xhttp-path" value="/xhttp" style="max-width:120px" placeholder="/xhttp" />
                <button type="button" class="btn ghost small" id="ad43-xhttp-btn">${esc(t('antiDpi43.xhttpCreate') || (en ? 'Create XHTTP Backup' : 'ساخت نسخه XHTTP'))}</button>
              </div>
            </div>
            <div style="display:grid;gap:8px">
              <strong>${esc(t('antiDpi43.relayTitle') || (en ? '1-Click Relay / Residential Chain' : 'زنجیره‌سازی معکوس (Relay / Residential)'))}</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <select class="input" id="ad43-entry" style="flex:1;min-width:150px" aria-label="Entry Relay">
                  <option value="">${esc(en ? 'Entry (Relay)...' : 'سرور ورودی (رله)...')}</option>
                  ${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}
                </select>
                <select class="input" id="ad43-exit" style="flex:1;min-width:150px" aria-label="Exit Node">
                  <option value="">${esc(en ? 'Exit (Clean IP)...' : 'سرور خروجی (نهایی)...')}</option>
                  ${nodes.map((n) => `<option value="${esc(n.id)}">${esc(n.name)}</option>`).join('')}
                </select>
                <button type="button" class="btn ghost small" id="ad43-relay-btn">${esc(t('antiDpi43.relayLink') || (en ? 'Link Chain' : 'اتصال زنجیره'))}</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    $('#ad43-close', root)?.addEventListener('click', close);
    $('#ad43-backdrop', root)?.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    $('#ad43-save', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/v3/anti-dpi/options', {
          utlsRotation: Boolean($('#ad43-utls', root)?.checked),
          dnsPoolEnabled: Boolean($('#ad43-dnspool', root)?.checked),
          blockDnsLeakUdp53: Boolean($('#ad43-udp53', root)?.checked),
          paddingProfile: $('#ad43-padding', root)?.value || 'balanced',
        });
        if (res && res.state) state.S = res.state;
        toast(en ? 'Anti-DPI Pro options saved.' : 'تنظیمات ضد DPI پیشرفته ذخیره شد.', 'ok');
        close();
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#ad43-xhttp-btn', root)?.addEventListener('click', async () => {
      const nodeId = $('#ad43-xhttp-node', root)?.value;
      const pathVal = $('#ad43-xhttp-path', root)?.value || '/xhttp';
      if (!nodeId) return toast(en ? 'Select a VLESS/VMess/Trojan node first.' : 'ابتدا یک سرور VLESS/VMess/Trojan انتخاب کنید.', 'warn');
      try {
        const res = await api('POST', '/api/v3/xhttp-fallback', { nodeId, path: pathVal });
        if (res && res.state) state.S = res.state;
        toast(en ? `Created: ${(res && res.node && res.node.name) || 'XHTTP backup'}` : `ساخته شد: ${(res && res.node && res.node.name) || 'XHTTP'}`, 'ok');
        close();
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#ad43-relay-btn', root)?.addEventListener('click', async () => {
      const entryNodeId = $('#ad43-entry', root)?.value;
      const exitNodeId = $('#ad43-exit', root)?.value;
      try {
        const res = await api('POST', '/api/v3/relay-chain', { entryNodeId, exitNodeId });
        if (res && res.state) state.S = res.state;
        toast(en ? `Chain linked: ${res.entryName} → ${res.exitName}` : `زنجیره متصل شد: ${res.entryName} ← ${res.exitName}`, 'ok');
        close();
        renderDashboard();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function openAntiDpiAbTestModal() {
    const root = $('#modal-root');
    if (!root) return;
    const en = I18N.getLang() === 'en';
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    const renderLoading = () => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="abtest-backdrop">
          <div class="modal-card" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(en ? 'Anti-DPI A/B Test' : 'تست A/B ضد DPI')}</h3>
              <button type="button" class="icon-btn" id="abtest-close">✕</button>
            </div>
            <div class="modal-body" style="text-align:center;padding:24px 16px">
              <div class="caption">${esc(en ? 'Measuring real TCP/TLS handshake probes (baseline vs current round)...' : 'در حال اندازه‌گیری واقعی TCP و هندشیک TLS (دور پایه در برابر دور دوم)...')}</div>
            </div>
          </div>
        </div>
      `;
      $('#abtest-close', root)?.addEventListener('click', close);
      $('#abtest-backdrop', root)?.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    };
    renderLoading();
    try {
      const r = await api('POST', '/api/v3/ab-test', { samples: 3 });
      const b = r.baseline || {};
      const c = r.candidate || {};
      const deltaTxt = r.deltaMs === null ? '—' : `${r.deltaMs > 0 ? '+' : ''}${r.deltaMs} ms`;
      const passTxt = `${r.passDelta > 0 ? '+' : ''}${Math.round((r.passDelta || 0) * 100)}%`;
      root.innerHTML = `
        <div class="modal-backdrop" id="abtest-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(en ? 'Anti-DPI A/B Test Results' : 'نتیجه تست A/B ضد DPI')}</h3>
              <button type="button" class="icon-btn" id="abtest-close">✕</button>
            </div>
            <div class="modal-body">
              <div class="caption" style="margin-bottom:10px">
                <bdi class="ltr">${esc((r.target && r.target.nodeName) || '')} (${esc((r.target && r.target.host) || '')}:${esc((r.target && r.target.port) || 443)})</bdi>
                ${(r.activeTactics && r.activeTactics.length) ? ` · ${esc(r.activeTactics.join(', '))}` : ''}
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px">
                <div class="card" style="padding:10px 12px">
                  <div class="caption">${esc(en ? 'Round A (Baseline)' : 'دور A (پایه)')}</div>
                  <strong class="ltr">${b.avgMs !== null && b.avgMs !== undefined ? `${fmtNum(b.avgMs)} ms` : '—'}</strong>
                  <div class="caption ltr">${fmtNum(b.okCount || 0)}/${fmtNum(b.samples || 0)} · Jitter ${b.jitterMs ?? '—'}ms · TLS ${b.tlsOk ? 'OK' : 'FAIL'}</div>
                </div>
                <div class="card" style="padding:10px 12px">
                  <div class="caption">${esc(en ? 'Round B (Active)' : 'دور B (فعلی)')}</div>
                  <strong class="ltr">${c.avgMs !== null && c.avgMs !== undefined ? `${fmtNum(c.avgMs)} ms` : '—'}</strong>
                  <div class="caption ltr">${fmtNum(c.okCount || 0)}/${fmtNum(c.samples || 0)} · Jitter ${c.jitterMs ?? '—'}ms · TLS ${c.tlsOk ? 'OK' : 'FAIL'}</div>
                </div>
                <div class="card" style="padding:10px 12px">
                  <div class="caption">${esc(en ? 'Measured Delta' : 'اختلاف اندازه‌گیری')}</div>
                  <strong class="ltr">${esc(deltaTxt)}</strong>
                  <div class="caption ltr">${esc(en ? 'Pass Δ' : 'تغییر موفقیت')}: ${esc(passTxt)}</div>
                </div>
              </div>
              <div class="card" style="padding:10px 12px;margin-bottom:10px">
                <div>${esc(en ? r.recommendationEn : r.recommendationFa)}</div>
              </div>
              <div style="display:flex;gap:8px;justify-content:flex-end">
                <button type="button" class="btn ghost small" id="abtest-rerun">${esc(en ? 'Re-run' : 'اجرای مجدد')}</button>
                <button type="button" class="btn primary small" id="abtest-done">${esc(en ? 'Close' : 'بستن')}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      $('#abtest-close', root)?.addEventListener('click', close);
      $('#abtest-done', root)?.addEventListener('click', close);
      $('#abtest-rerun', root)?.addEventListener('click', () => openAntiDpiAbTestModal());
      $('#abtest-backdrop', root)?.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
    } catch (err) {
      close();
      toast(err.message, 'err');
    }
  }

  async function openNodeAuditModal() {
    const root = $('#modal-root');
    if (!root) return;
    const lang = I18N.getLang();
    const en = lang === 'en';
    let data;
    try {
      data = await api('GET', '/api/v3/node-audit');
    } catch (err) {
      toast(err.message, 'err');
      return;
    }
    const draw = (report) => {
      const s = (report && report.summary) || {};
      const dupes = Array.isArray(report && report.duplicateGroups) ? report.duplicateGroups : [];
      const broken = Array.isArray(report && report.brokenNodes) ? report.brokenNodes : [];
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="naud-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(en ? 'Server Health, Compatibility & Duplicate Audit' : 'ممیزی سلامت، سازگاری هسته‌ها و سرورهای تکراری')}</h3>
              <button type="button" class="icon-btn" id="naud-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:14px">
                <div class="card" style="padding:10px 12px"><div class="caption">${esc(en ? 'Total' : 'کل سرورها')}</div><strong class="ltr">${fmtNum(s.total || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">sing-box</div><strong class="ltr">${fmtNum(s.singBoxCompatible || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">Xray</div><strong class="ltr">${fmtNum(s.xrayCompatible || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">Mihomo</div><strong class="ltr">${fmtNum(s.mihomoCompatible || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">${esc(en ? 'Duplicates' : 'تکراری')}</div><strong class="ltr">${fmtNum(s.duplicateNodeCount || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">${esc(en ? 'Broken' : 'خراب')}</div><strong class="ltr">${fmtNum(s.brokenCount || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">${esc(en ? 'Insecure TLS' : 'TLS ناامن')}</div><strong class="ltr">${fmtNum(s.insecureCount || 0)}</strong></div>
                <div class="card" style="padding:10px 12px"><div class="caption">${esc(en ? 'Missing uTLS' : 'بدون uTLS')}</div><strong class="ltr">${fmtNum(s.missingUtlsCount || 0)}</strong></div>
              </div>
              ${dupes.length ? `
                <div style="margin-bottom:12px">
                  <div class="caption" style="margin-bottom:6px">${esc(en ? `Duplicate groups (${dupes.length})` : `گروه‌های تکراری (${fmtNum(dupes.length)})`)}</div>
                  <div class="advisor-list">
                    ${dupes.slice(0, 12).map((g) => `
                      <div class="advisor-item sev-low">
                        <div class="advisor-copy">
                          <div class="advisor-head">
                            <span class="sev-pill">×${fmtNum(g.count)}</span>
                            <span>${esc(g.keepName)}</span>
                          </div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
              ${broken.length ? `
                <div style="margin-bottom:12px">
                  <div class="caption" style="margin-bottom:6px">${esc(en ? `Broken configs (${broken.length})` : `کانفیگ‌های خراب (${fmtNum(broken.length)})`)}</div>
                  <div class="advisor-list">
                    ${broken.slice(0, 12).map((b) => `
                      <div class="advisor-item sev-high">
                        <div class="advisor-copy">
                          <div class="advisor-head">
                            <span class="sev-pill">${esc(b.protocol)}</span>
                            <span>${esc(b.name)} — ${esc(b.reason)}</span>
                          </div>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
              ${!dupes.length && !broken.length && !(s.insecureCount) ? `<div class="caption">${esc(t('advisor.allGood'))}</div>` : ''}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                ${dupes.length ? `<button type="button" class="btn ghost" id="naud-fix-dupes">${esc(en ? 'Remove Duplicates' : 'حذف تکراری‌ها')}</button>` : ''}
                ${(dupes.length || broken.length) ? `<button type="button" class="btn primary" id="naud-fix-all">${esc(en ? 'Clean Duplicates & Broken' : 'پاک‌سازی تکراری و خراب')}</button>` : ''}
                <button type="button" class="btn ghost" id="naud-done">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#naud-close', root)?.addEventListener('click', close);
      $('#naud-done', root)?.addEventListener('click', close);
      $('#naud-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'naud-backdrop') close(); });
      const applyFix = async (removeBroken) => {
        try {
          const res = await api('POST', '/api/v3/node-audit/fix', { dedupe: true, removeBroken });
          if (res.state) state.data = res.state;
          toast(
            en
              ? `Cleaned ${res.removedTotal} item(s) (${res.removedDuplicates} dup, ${res.removedBroken} broken)`
              : `${fmtNum(res.removedTotal)} مورد پاک‌سازی شد (${fmtNum(res.removedDuplicates)} تکراری، ${fmtNum(res.removedBroken)} خراب)`,
            res.removedTotal ? 'ok' : 'info'
          );
          renderConfigs();
          draw(res.audit);
        } catch (err) {
          toast(err.message, 'err');
        }
      };
      $('#naud-fix-dupes', root)?.addEventListener('click', () => applyFix(false));
      $('#naud-fix-all', root)?.addEventListener('click', () => applyFix(true));
    };
    draw(data);
  }

  function openFingerprintAuditModal(node, audit) {
    const root = $('#modal-root');
    if (!root || !node || !audit) return;
    const lang = I18N.getLang();
    const scoreClass = audit.score >= 80 ? 'badge-ok' : (audit.score >= 55 ? 'badge-warn' : 'badge-danger');
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="fp-backdrop">
        <div class="modal-card modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>TLS Fingerprint Drift Guard — ${esc(node.name)}</h3>
            <button type="button" class="icon-btn" id="fp-close">✕</button>
          </div>
          <div class="modal-body">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
              <span class="${scoreClass}">Score: ${fmtNum(audit.score)}/100</span>
              <span class="proto-tag">${esc(audit.riskLevel)}</span>
            </div>
            ${!(audit.warnings && audit.warnings.length)
              ? `<div class="caption">${esc(t('advisor.allGood'))}</div>`
              : `<div class="advisor-list">
                  ${audit.warnings.map((w) => `
                    <div class="advisor-item sev-${esc(w.level || 'low')}">
                      <div class="advisor-copy">
                        <div class="advisor-head">
                          <span class="sev-pill">${esc(w.code)}</span>
                          <span>${esc(lang === 'en' ? w.messageEn : w.messageFa)}</span>
                        </div>
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns">
              <button type="button" class="btn ghost" id="fp-fix-utls">Apply chrome uTLS</button>
              <button type="button" class="btn primary" id="fp-done">${esc(t('common.close'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#fp-close', root)?.addEventListener('click', close);
    $('#fp-done', root)?.addEventListener('click', close);
    $('#fp-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'fp-backdrop') close(); });
    $('#fp-fix-utls', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/advisor/apply', { action: { type: 'node-utls', nodeId: node.id, fingerprint: 'chrome' } });
        toast(t('common.success'), 'ok');
        close();
        renderConfigs();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function openAdaptTlsModal(node) {
    const root = $('#modal-root');
    if (!root || !node) return;
    let loading = true;
    let data = null;

    const draw = () => {
      root.hidden = false;
      const prop = data && data.proposal;
      root.innerHTML = `
        <div class="modal-backdrop" id="adp-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('configs.adaptTlsTitle'))} — ${esc(node.name)}</h3>
              <button type="button" class="icon-btn" id="adp-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
                <input class="input ltr" id="adp-cands" style="flex:1" placeholder="cdn.jsdelivr.net, fonts.googleapis.com">
                <button type="button" class="btn ghost small" id="adp-rescan" ${loading ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('configs.adaptTlsScan'))}</button>
              </div>
              ${loading ? `<div class="caption">${esc(t('configs.adaptTlsScanning'))}</div>` : prop ? `
                <div class="kpi-strip" style="margin-bottom:12px">
                  <div class="kpi-tile"><span class="kpi-label">SNI</span><strong class="kpi-val ltr">${esc(prop.sni)}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">ALPN</span><strong class="kpi-val ltr">${esc((prop.alpn || []).join(', '))}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">uTLS</span><strong class="kpi-val ltr">${esc(prop.fingerprint)}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">Fragment</span><strong class="kpi-val">${prop.fragmentRecommended ? 'Recommended' : 'Optional'}</strong></div>
                </div>
                ${(prop.certSans && prop.certSans.length) ? `
                  <div class="dest-chips" style="margin-bottom:10px">
                    ${prop.certSans.map((s) => `<span class="dest-chip ltr">SAN: ${esc(s)}</span>`).join('')}
                  </div>
                ` : ''}
                <div class="node-list">
                  ${(prop.testedSnis || []).slice(0, 8).map((r) => `
                    <div class="node-row" style="padding:7px 11px">
                      <span class="ltr">${esc(r.sni)} ${r.fromCertSan ? '<span class="nav-badge" style="font-size:10px">SAN</span>' : ''}</span>
                      <span class="ping-badge ${r.ok ? 'is-good' : 'is-bad'} ltr">${r.ok ? `${fmtNum(r.ms)} ms` : (r.stage || 'fail')}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                ${prop ? `<button type="button" class="btn primary" id="adp-apply" ${loading ? 'disabled' : ''}>${esc(t('configs.adaptTlsApply'))}</button>` : ''}
                <button type="button" class="btn ghost" id="adp-done">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#adp-close', root)?.addEventListener('click', close);
      $('#adp-done', root)?.addEventListener('click', close);
      $('#adp-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'adp-backdrop') close(); });
      $('#adp-rescan', root)?.addEventListener('click', () => runProbe(false));
      $('#adp-apply', root)?.addEventListener('click', () => runProbe(true));
    };

    const runProbe = async (apply) => {
      const candsRaw = ($('#adp-cands', root)?.value || '').split(',').map((x) => x.trim()).filter(Boolean);
      loading = true;
      draw();
      try {
        const res = await api('POST', `/api/nodes/${node.id}/adapt-tls`, { candidates: candsRaw, apply });
        data = res;
        if (apply) {
          toast(t('common.success'), 'ok');
          root.hidden = true;
          root.innerHTML = '';
          renderConfigs();
          return;
        }
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        loading = false;
        if (!root.hidden) draw();
      }
    };

    draw();
    await runProbe(false);
  }

  async function openCdnScanModal(targetNode) {
    const root = $('#modal-root');
    if (!root) return;
    const netKey = (state.S && state.S.network && state.S.network.networkKey) || 'default';
    const renderBody = (scanning, list, poolList) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="cdn-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('configs.cleanIpTitle'))}${targetNode ? ` — ${esc(targetNode.name)}` : ''}</h3>
              <button type="button" class="icon-btn" id="cdn-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
                <span class="nav-badge ltr">${esc(netKey)}</span>
                <span class="caption ltr">Pool: ${fmtNum((poolList || []).length)} IPs</span>
              </div>
              ${scanning ? `<div class="caption">${esc(t('configs.cleanIpScanning'))}</div>` : `
                <div class="node-list">
                  ${(list || []).slice(0, 8).map((ep) => `
                    <div class="node-row" style="padding:8px 12px">
                      <span class="ltr"><strong>${esc(ep.host)}</strong>:${esc(ep.port)}</span>
                      <div style="display:flex;gap:8px;align-items:center">
                        <span class="ping-badge ${ep.ok ? 'is-good' : 'is-bad'} ltr">${ep.ok ? `${ep.ms} ms` : 'timeout'}</span>
                        ${targetNode
                          ? `<button type="button" class="btn primary small" data-apply-ip="${esc(ep.host)}">${esc(t('configs.cleanIpApply'))}</button>`
                          : `<button type="button" class="btn ghost small" data-copy-ip="${esc(ep.host)}">${esc(t('common.copy'))}</button>`
                        }
                      </div>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns">
                <button type="button" class="btn ghost" id="cdn-rescan" ${scanning ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('common.refresh'))}</button>
                <button type="button" class="btn primary" id="cdn-done">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#cdn-close', root)?.addEventListener('click', close);
      $('#cdn-done', root)?.addEventListener('click', close);
      $('#cdn-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'cdn-backdrop') close(); });
      $('#cdn-rescan', root)?.addEventListener('click', runScan);
      $$('[data-copy-ip]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copyIp)));
      $$('[data-apply-ip]', root).forEach((b) => {
        b.addEventListener('click', async () => {
          try {
            await api('POST', `/api/nodes/${targetNode.id}/apply-ip`, { ip: b.dataset.applyIp });
            toast(t('common.success'), 'ok');
            close();
            renderConfigs();
          } catch (err) { toast(err.message, 'err'); }
        });
      });
    };

    const runScan = async () => {
      renderBody(true, [], []);
      try {
        const res = await api('POST', '/api/clean-ip/pool/scan', { port: (targetNode && targetNode.port) || 443 });
        state.cdnScan = res.endpoints || [];
        window.__sayebanLastCfScan = state.cdnScan.map((e) => (typeof e === 'string' ? e : (e.ip || e.host || ''))).filter(Boolean);
        renderBody(false, state.cdnScan, res.pool || []);
      } catch (err) {
        toast(err.message, 'err');
        renderBody(false, [], []);
      }
    };
    runScan();
  }

  async function openLanShareModal() {
    const root = $('#modal-root');
    if (!root) return;
    try {
      const info = await api('GET', '/api/network/lan-info');
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="lan-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('dash.lanTitle'))}</h3>
              <button type="button" class="icon-btn" id="lan-close">✕</button>
            </div>
            <div class="modal-body">
              ${!info.allowLan ? `<div class="hero-error" style="margin-bottom:12px">${esc(t('dash.lanDisabledWarn'))}</div>` : ''}
              <div class="ed-grid" style="align-items:center">
                <div style="text-align:center">
                  ${window.SayebanQR ? window.SayebanQR.renderSvg(info.httpUrl, 190) : ''}
                  <div class="caption ltr" style="margin-top:8px">HTTP / HTTPS</div>
                </div>
                <div>
                  <div class="field"><span>HTTP Proxy</span><input class="input ltr" readonly value="${esc(info.httpUrl)}"></div>
                  <div class="field"><span>SOCKS5 Proxy</span><input class="input ltr" readonly value="${esc(info.socksUrl)}"></div>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
                    <button type="button" class="btn ghost small" id="lan-copy-http">${ICONS.copy} HTTP</button>
                    <button type="button" class="btn ghost small" id="lan-copy-socks">${ICONS.copy} SOCKS5</button>
                    <button type="button" class="btn primary small" id="lan-fw-allow">${ICONS.shield} ${esc(t('dash.lanFirewallBtn'))}</button>
                  </div>
                  ${(info.addresses || []).length ? `<div class="dest-chips" style="margin-top:10px">${info.addresses.map((a) => `<span class="dest-chip ltr">${esc(a.iface)}: ${esc(a.ip)}:${esc(info.port)}</span>`).join('')}</div>` : ''}
                </div>
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="lan-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#lan-close', root)?.addEventListener('click', close);
      $('#lan-done', root)?.addEventListener('click', close);
      $('#lan-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'lan-backdrop') close(); });
      $('#lan-copy-http', root)?.addEventListener('click', () => copyText(info.httpUrl));
      $('#lan-copy-socks', root)?.addEventListener('click', () => copyText(info.socksUrl));
      $('#lan-fw-allow', root)?.addEventListener('click', async () => {
        try {
          const r = await api('POST', '/api/network/firewall-allow', { port: info.port });
          toast(r.message || t('common.success'), 'ok');
        } catch (err) { toast(err.message, 'err'); }
      });
    } catch (err) { toast(err.message, 'err'); }
  }

  async function openSniTestModal() {
    const root = $('#modal-root');
    if (!root) return;
    const S = state.S || {};
    const activeNode = (S.nodes || []).find((n) => n.id === S.selected) || (S.nodes || [])[0] || null;
    const defHost = (activeNode && activeNode.host) || '104.16.132.229';
    const defCandidates = 'www.microsoft.com, speed.cloudflare.com, cdn.jsdelivr.net, fonts.googleapis.com, www.apple.com';

    const renderBody = (scanning, results) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="sni-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('diag.sniTitle'))}</h3>
              <button type="button" class="icon-btn" id="sni-close">✕</button>
            </div>
            <div class="modal-body">
              <div class="ed-grid" style="margin-bottom:10px">
                <label class="field"><span>${esc(t('diag.sniTargetHost'))}</span><input class="input ltr" id="sni-host" value="${esc(defHost)}"></label>
                <label class="field"><span>${esc(t('diag.sniCandidates'))}</span><input class="input ltr" id="sni-list" value="${esc(defCandidates)}"></label>
              </div>
              <button type="button" class="btn primary small" id="sni-run" ${scanning ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.sniStart'))}</button>
              <div class="node-list" style="margin-top:12px">
                ${scanning ? `<div class="caption">${esc(t('common.loading'))}</div>` : (results || []).map((r) => `
                  <div class="node-row" style="padding:8px 12px">
                    <span class="ltr"><strong>${esc(r.sni)}</strong> ${r.protocol ? `(${esc(r.protocol)})` : ''}</span>
                    <div style="display:flex;gap:8px;align-items:center">
                      <span class="ping-badge ${r.ok ? 'is-good' : 'is-bad'} ltr">${r.ok ? `${r.ms} ms` : esc(r.error || 'fail')}</span>
                      ${r.ok ? `<button type="button" class="btn ghost small" data-copy-sni="${esc(r.sni)}">${esc(t('common.copy'))}</button>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="sni-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#sni-close', root)?.addEventListener('click', close);
      $('#sni-done', root)?.addEventListener('click', close);
      $('#sni-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'sni-backdrop') close(); });
      $$('[data-copy-sni]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.copySni)));
      $('#sni-run', root)?.addEventListener('click', async () => {
        const host = ($('#sni-host', root)?.value || '').trim();
        const candidates = ($('#sni-list', root)?.value || '').split(',').map((x) => x.trim()).filter(Boolean);
        renderBody(true, []);
        try {
          const res = await api('POST', '/api/tools/sni-check', { host, port: 443, candidates });
          renderBody(false, res.results || []);
        } catch (err) {
          toast(err.message, 'err');
          renderBody(false, []);
        }
      });
    };
    renderBody(false, []);
  }

  function openSubDiffModal(sub) {
    const root = $('#modal-root');
    if (!root || !sub) return;
    const d = sub.lastDiff;
    root.hidden = false;
    root.innerHTML = `
      <div class="modal-backdrop" id="diff-backdrop">
        <div class="modal-card modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${esc(t('subs.diffTitle'))} — ${esc(sub.name)}</h3>
            <button type="button" class="icon-btn" id="diff-close">✕</button>
          </div>
          <div class="modal-body">
            ${!d ? `<div class="caption">${esc(t('subs.diffNone'))}</div>` : `
              <div class="kpi-strip" style="margin-bottom:12px">
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffAdded'))}</span><strong class="kpi-val" style="color:var(--teal)">+${fmtNum((d.added || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffRemoved'))}</span><strong class="kpi-val" style="color:var(--danger)">-${fmtNum((d.removed || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffChanged'))}</span><strong class="kpi-val" style="color:var(--amber)">~${fmtNum((d.changed || []).length)}</strong></div>
                <div class="kpi-tile"><span class="kpi-label">${esc(t('subs.diffUnchanged'))}</span><strong class="kpi-val">${fmtNum(d.unchanged || 0)}</strong></div>
              </div>
              <div class="node-list" style="max-height:260px;overflow:auto">
                ${(d.added || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--teal)">+ ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffAdded'))}</span></div>`).join('')}
                ${(d.changed || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--amber)">~ ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffChanged'))}</span></div>`).join('')}
                ${(d.removed || []).map((x) => `<div class="node-row" style="padding:7px 10px"><span style="color:var(--danger)">- ${esc(x.name)}</span><span class="proto-tag">${esc(t('subs.diffRemoved'))}</span></div>`).join('')}
              </div>
            `}
          </div>
          <div class="modal-foot">
            <div class="modal-foot-btns"><button type="button" class="btn primary" id="diff-done">${esc(t('common.close'))}</button></div>
          </div>
        </div>
      </div>
    `;
    const close = () => { root.hidden = true; root.innerHTML = ''; };
    $('#diff-close', root)?.addEventListener('click', close);
    $('#diff-done', root)?.addEventListener('click', close);
    $('#diff-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'diff-backdrop') close(); });
  }

  async function openRouteBenchmarkModal() {
    const root = $('#modal-root');
    if (!root) return;
    const defUrl = (state.S && state.S.settings && state.S.settings.testUrl) || 'https://cp.cloudflare.com/generate_204';
    const renderBody = (running, result) => {
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="bench-backdrop">
          <div class="modal-card modal-wide" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(t('diag.routeBenchTitle'))}</h3>
              <button type="button" class="icon-btn" id="bench-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="display:flex;gap:8px;margin-bottom:12px">
                <input class="input ltr" id="bench-url" value="${esc((result && result.url) || defUrl)}" placeholder="${esc(t('diag.routeBenchTarget'))}">
                <button type="button" class="btn primary small" id="bench-run" ${running ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.routeBenchStart'))}</button>
              </div>
              <div class="node-list">
                ${running ? `<div class="caption">${esc(t('common.loading'))}</div>` : ((result && result.routes) || []).map((r) => `
                  <div class="node-row" style="padding:9px 12px">
                    <div>
                      <strong>${esc(r.label)}</strong>
                      <div class="caption">${esc(r.id.toUpperCase())}${r.status ? ` · HTTP ${r.status}` : ''}${!r.ok && r.error ? ` · ${esc(r.error)}` : ''}</div>
                    </div>
                    <span class="ping-badge ${r.ok ? 'is-good' : (r.available === false ? '' : 'is-bad')} ltr">
                      ${r.ok ? `${r.ms} ms` : (r.available === false ? 'N/A' : 'Fail')}
                    </span>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="modal-foot">
              <div class="modal-foot-btns"><button type="button" class="btn primary" id="bench-done">${esc(t('common.close'))}</button></div>
            </div>
          </div>
        </div>
      `;
      const close = () => { root.hidden = true; root.innerHTML = ''; };
      $('#bench-close', root)?.addEventListener('click', close);
      $('#bench-done', root)?.addEventListener('click', close);
      $('#bench-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'bench-backdrop') close(); });
      $('#bench-run', root)?.addEventListener('click', async () => {
        const url = ($('#bench-url', root)?.value || '').trim() || defUrl;
        renderBody(true, { url, routes: [] });
        try {
          const res = await api('POST', '/api/tools/route-benchmark', { url });
          renderBody(false, res);
        } catch (err) {
          toast(err.message, 'err');
          renderBody(false, { url, routes: [] });
        }
      });
    };
    renderBody(false, null);
  }

  /* ---------------------------- Subscriptions View ------------------------- */
  function renderSubscriptions() {
    const root = $('#subs-root');
    if (!root || !state.S) return;
    const lang = I18N.getLang();
    const subs = state.S.subscriptions || [];
    root.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.rss} ${esc(t('subs.title'))}</h3>
          <button type="button" class="btn ghost small" id="sub-mahsang-btn" ${state.busy.mahsang ? 'disabled' : ''}>${ICONS.globe} ${esc(state.busy.mahsang ? (lang === 'en' ? 'Fetching MahsaNG...' : 'در حال دریافت MahsaNG...') : (lang === 'en' ? 'Add MahsaNG Free Sub' : 'افزودن اشتراک رایگان MahsaNG'))}</button>
        </div>
        <div class="grid-3">
          <input class="input ltr" id="sub-url-input" placeholder="${esc(t('subs.urlPlaceholder'))}">
          <input class="input" id="sub-name-input" placeholder="${esc(t('subs.namePlaceholder'))}">
          <div style="display:flex;gap:8px">
            <button type="button" class="btn primary" id="sub-add-btn" style="flex:1">${ICONS.plus} ${esc(t('subs.addBtn'))}</button>
            <button type="button" class="btn ghost" id="sub-upd-all">${ICONS.refresh} ${esc(t('subs.updateAll'))}</button>
          </div>
        </div>
      </div>
      ${subs.length === 0 ? `<div class="empty-box">${esc(t('subs.empty'))}</div>` : `
        <div class="grid-2">
          ${subs.map((s) => {
            const u = s.usage || {};
            const total = Number(u.total || 0);
            const used = Number(u.upload || 0) + Number(u.download || 0);
            const pct = total > 0 ? Math.max(2, Math.min(100, Math.round(((total - used) / total) * 100))) : 100;
            const d = s.lastDiff;
            const diffSummary = d ? `+${(d.added || []).length} / -${(d.removed || []).length} / ~${(d.changed || []).length}` : '';
            return `
              <div class="card">
                <div class="card-head-row">
                  <strong>${esc(s.name)}</strong>
                  <div style="display:flex;gap:6px;align-items:center">
                    ${diffSummary ? `<span class="nav-badge ltr">${esc(diffSummary)}</span>` : ''}
                    <span class="nav-badge">${fmtNum(s.count || 0)} ${esc(t('subs.configsCount'))}</span>
                  </div>
                </div>
                <div class="caption ltr" style="word-break:break-all;margin-bottom:8px">${esc(maskHost(s.url))}</div>
                ${total > 0 ? `
                  <div class="caption num">${esc(formatBytes(Math.max(0, total - used)))} ${esc(t('dash.remainingOf'))} ${esc(formatBytes(total))}</div>
                  <div class="sub-progress"><div class="sub-progress-fill" style="width:${pct}%"></div></div>
                ` : ''}
                ${s.lastError ? `<div class="ed-error">${esc(s.lastError)}</div>` : ''}
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center">
                  <button type="button" class="btn primary small" data-sub-share="${esc(s.id)}">${ICONS.share} ${esc(t('subs.shareBtn'))}</button>
                  <button type="button" class="btn ghost small" data-sub-upd="${esc(s.id)}">${ICONS.refresh} ${esc(t('subs.updateOne'))}</button>
                  <button type="button" class="btn ghost small" data-sub-diff="${esc(s.id)}">${esc(t('subs.diffBtn'))}</button>
                  <button type="button" class="btn ghost small" data-sub-mirrors="${esc(s.id)}">${ICONS.globe} ${esc(t('subs.mirrorsBtn'))}${s.mirrorUrls && s.mirrorUrls.length ? ` (${fmtNum(s.mirrorUrls.length)})` : ''}</button>
                  <button type="button" class="btn ghost small" data-sub-prune="${esc(s.id)}">${ICONS.trash} ${esc(t('subs.pruneSub'))}</button>
                  <button type="button" class="btn danger-ghost small" data-sub-del="${esc(s.id)}">${ICONS.trash} ${esc(t('common.delete'))}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    $('#sub-add-btn', root)?.addEventListener('click', async () => {
      const url = ($('#sub-url-input', root)?.value || '').trim();
      const name = ($('#sub-name-input', root)?.value || '').trim();
      if (!url) return;
      try {
        await api('POST', '/api/subscriptions', { url, name });
        toast(t('common.success'), 'ok');
        renderSubscriptions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sub-mahsang-btn', root)?.addEventListener('click', () => runMahsaNgImport(false, () => renderSubscriptions()));
    $('#sub-upd-all', root)?.addEventListener('click', async () => {
      for (const s of subs) {
        try { await api('POST', `/api/subscriptions/${s.id}/update`, {}); } catch {}
      }
      toast(t('common.success'), 'ok');
      renderSubscriptions();
    });
    $$('[data-sub-upd]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const res = await api('POST', `/api/subscriptions/${b.dataset.subUpd}/update`, {});
          const d = res.subscription && res.subscription.lastDiff;
          if (d) {
            toast(`+${(d.added || []).length} / -${(d.removed || []).length} / ~${(d.changed || []).length}`, 'ok');
          } else {
            toast(t('common.success'), 'ok');
          }
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-sub-diff]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const sub = subs.find((x) => x.id === b.dataset.subDiff);
        if (sub) openSubDiffModal(sub);
      });
    });
    $$('[data-sub-mirrors]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const sub = subs.find((x) => x.id === b.dataset.subMirrors);
        if (!sub) return;
        const mRoot = $('#modal-root');
        if (!mRoot) return;
        mRoot.hidden = false;
        mRoot.innerHTML = `
          <div class="modal-backdrop" id="mir-backdrop">
            <div class="modal-card" role="dialog" aria-modal="true">
              <div class="modal-head">
                <h3>${esc(t('subs.mirrorsTitle'))} — ${esc(sub.name)}</h3>
                <button type="button" class="icon-btn" id="mir-close">✕</button>
              </div>
              <div class="modal-body">
                <p class="caption" style="margin-top:0">${esc(t('subs.mirrorsHint'))}</p>
                <textarea class="input ltr" id="mir-lines" rows="5" placeholder="https://mirror.example.com/sub.txt&#10;dns-txt://sub.example.com">${esc((sub.mirrorUrls || []).join('\n'))}</textarea>
              </div>
              <div class="modal-foot">
                <div class="modal-foot-btns">
                  <button type="button" class="btn ghost" id="mir-cancel">${esc(t('common.cancel'))}</button>
                  <button type="button" class="btn primary" id="mir-save">${esc(t('common.save'))}</button>
                </div>
              </div>
            </div>
          </div>
        `;
        const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
        $('#mir-close', mRoot)?.addEventListener('click', closeM);
        $('#mir-cancel', mRoot)?.addEventListener('click', closeM);
        $('#mir-backdrop', mRoot)?.addEventListener('click', (e) => { if (e.target.id === 'mir-backdrop') closeM(); });
        $('#mir-save', mRoot)?.addEventListener('click', async () => {
          const mirrorUrls = ($('#mir-lines', mRoot)?.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
          try {
            await api('POST', `/api/subscriptions/${sub.id}/mirrors`, { mirrorUrls });
            toast(t('common.success'), 'ok');
            closeM();
            renderSubscriptions();
          } catch (err) { toast(err.message, 'err'); }
        });
      });
    });
    $$('[data-sub-prune]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          const res = await api('POST', '/api/nodes/prune-dead', { subscriptionId: b.dataset.subPrune, action: 'delete' });
          toast(`${fmtNum(res.affected || 0)} ${t('configs.pruneResult')}`, res.affected ? 'ok' : 'info');
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-sub-share]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const sub = subs.find((x) => x.id === b.dataset.subShare);
        if (sub) openSubShareModal(sub);
      });
    });
    $$('[data-sub-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/subscriptions/${b.dataset.subDel}`);
          renderSubscriptions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
  }

  async function openSubShareModal(sub) {
    const mRoot = $('#modal-root');
    if (!mRoot || !sub) return;
    const lang = I18N.getLang();
    const isEn = lang === 'en';
    mRoot.hidden = false;
    mRoot.innerHTML = `
      <div class="modal-backdrop" id="subsh-backdrop">
        <div class="modal-card" style="max-width:640px" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${ICONS.share} ${esc(t('subs.shareTitle'))} — ${esc(sub.name)}</h3>
            <button type="button" class="icon-btn" id="subsh-close">✕</button>
          </div>
          <div class="modal-body" id="subsh-body">
            <div class="caption">${esc(isEn ? 'Preparing share payload...' : 'در حال آماده‌سازی اطلاعات اشتراک‌گذاری...')}</div>
          </div>
        </div>
      </div>
    `;
    const close = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    $('#subsh-close', mRoot)?.addEventListener('click', close);
    $('#subsh-backdrop', mRoot)?.addEventListener('click', (e) => { if (e.target && e.target.id === 'subsh-backdrop') close(); });

    let data;
    try {
      const res = await api('GET', `/api/subscriptions/${encodeURIComponent(sub.id)}/share`);
      data = res.subscription;
    } catch (err) {
      const bodyEl = $('#subsh-body', mRoot);
      if (bodyEl) bodyEl.innerHTML = `<div class="ed-error">${esc(err.message)}</div>`;
      return;
    }
    if (!data) return;

    const dlTextFile = (content, fileName) => {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const safeFileBase = String(data.name || 'subscription').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sayeban-sub';
    const maskedDefault = Boolean(state.S && state.S.settings && state.S.settings.securityLock && state.S.settings.securityLock.maskSensitive);

    let tab = data.url ? 'qr' : 'bundle';
    let qrMode = 'url';
    let revealUrl = !maskedDefault;
    const dlEntries = [
      { key: 'url', label: isEn ? 'Subscription URL' : 'لینک اشتراک', value: data.url || '' },
      { key: 'v2rayng', label: 'v2rayNG', value: (data.deepLinks && data.deepLinks.v2rayng) || '' },
      { key: 'hiddify', label: 'Hiddify', value: (data.deepLinks && data.deepLinks.hiddify) || '' },
      { key: 'v2box', label: 'V2Box', value: (data.deepLinks && data.deepLinks.v2box) || '' },
      { key: 'streisand', label: 'Streisand', value: (data.deepLinks && data.deepLinks.streisand) || '' },
      { key: 'clash', label: 'Clash / Mihomo', value: (data.deepLinks && data.deepLinks.clash) || '' },
    ].filter((x) => Boolean(x.value));

    const draw = () => {
      const bodyEl = $('#subsh-body', mRoot);
      if (!bodyEl) return;
      const activeEntry = dlEntries.find((x) => x.key === qrMode) || dlEntries[0] || { key: 'url', label: '', value: '' };
      const qrMarkup = activeEntry.value && window.SayebanQR ? window.SayebanQR.renderSvg(activeEntry.value, 224) : '';
      const lockedNote = data.lockedNodesCount > 0
        ? `<div class="caption" style="margin-top:6px;color:var(--warn)">${esc(isEn ? `${data.lockedNodesCount} locked .syb node(s) are excluded for security.` : `${fmtNum(data.lockedNodesCount)} سرور قفل‌شده (.syb) برای امنیت از خروجی خام حذف شده است.`)}</div>`
        : '';

      bodyEl.innerHTML = `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
          <button type="button" class="btn ${tab === 'qr' ? 'primary' : 'ghost'} small" data-subsh-tab="qr" ${!data.url ? 'disabled' : ''}>${ICONS.qr} ${esc(isEn ? 'Link & QR' : 'لینک و QR')}</button>
          <button type="button" class="btn ${tab === 'bundle' ? 'primary' : 'ghost'} small" data-subsh-tab="bundle">${ICONS.copy} ${esc(isEn ? 'Servers Bundle' : 'بسته سرورها (Base64 / خام)')}</button>
          <button type="button" class="btn ${tab === 'text' ? 'primary' : 'ghost'} small" data-subsh-tab="text">${ICONS.globe} ${esc(isEn ? 'Mirrors & Text' : 'متن آماده و آینه‌ها')}</button>
        </div>

        ${tab === 'qr' ? `
          <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:flex-start">
            <div style="flex:0 0 auto;margin:0 auto;text-align:center">
              <div style="padding:10px;background:#ffffff;border-radius:14px;display:inline-block">${qrMarkup}</div>
              <div class="caption" style="margin-top:8px">${esc(activeEntry.label)}</div>
            </div>
            <div style="flex:1;min-width:240px;display:flex;flex-direction:column;gap:10px">
              <label class="field" style="margin:0">
                <span>${esc(isEn ? 'QR / Import Format' : 'فرمت QR و ورود خودکار')}</span>
                <select class="input" id="subsh-qr-mode">
                  ${dlEntries.map((x) => `<option value="${esc(x.key)}" ${x.key === activeEntry.key ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}
                </select>
              </label>
              <label class="field" style="margin:0">
                <span>${esc(isEn ? 'Link' : 'لینک اشتراک')}</span>
                <textarea class="input ltr" rows="3" readonly id="subsh-url-box" style="font-size:11.5px">${esc(revealUrl ? activeEntry.value : '••••••••••••••••••••••••')}</textarea>
              </label>
              <div style="display:flex;flex-wrap:wrap;gap:8px">
                <button type="button" class="btn primary small" id="subsh-copy-active">${ICONS.copy} ${esc(isEn ? 'Copy Link' : 'کپی لینک')}</button>
                <button type="button" class="btn ghost small" id="subsh-toggle-mask">${esc(revealUrl ? (isEn ? 'Hide' : 'مخفی کردن') : (isEn ? 'Reveal' : 'نمایش'))}</button>
                ${window.SayebanQRStudio ? `<button type="button" class="btn ghost small" id="subsh-open-studio">${ICONS.qr} ${esc(isEn ? 'QR Studio (PNG/SVG)' : 'استودیو QR (PNG/SVG)')}</button>` : ''}
              </div>
              <div class="caption" style="margin-top:2px">${esc(isEn ? 'Quick copy deep-link for mobile clients:' : 'کپی سریع لینک ورود مستقیم به برنامه‌ها:')}</div>
              <div class="dest-chips">
                ${dlEntries.filter((x) => x.key !== 'url').map((x) => `<button type="button" class="dest-chip" data-subsh-dl="${esc(x.key)}">${esc(x.label)}</button>`).join('')}
              </div>
            </div>
          </div>
        ` : ''}

        ${tab === 'bundle' ? `
          <div style="display:flex;flex-direction:column;gap:12px">
            <div class="caption" style="margin:0">${esc(isEn ? `${data.shareableNodesCount} shareable server(s) ready to export as standard Base64 subscription or plain links.` : `${fmtNum(data.shareableNodesCount)} سرور قابل اشتراک آماده خروجی Base64 (سازگار با v2rayNG، NekoBox و V2Box) یا لینک‌های خام است.`)}</div>
            ${lockedNote}
            ${data.shareableNodesCount > 0 ? `
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap">
                  <strong>${esc(isEn ? 'Base64 Subscription (Standard)' : 'اشتراک Base64 (استاندارد)')}</strong>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn primary small" id="subsh-copy-b64">${ICONS.copy} ${esc(isEn ? 'Copy Base64' : 'کپی Base64')}</button>
                    <button type="button" class="btn ghost small" id="subsh-dl-b64">${ICONS.download} ${esc(isEn ? 'Download .txt' : 'دانلود .txt')}</button>
                  </div>
                </div>
                <textarea class="input ltr" rows="3" readonly style="font-size:11px">${esc(revealUrl ? data.base64Bundle : '••••••••••••••••••••••••')}</textarea>
              </div>
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap">
                  <strong>${esc(isEn ? 'Plain Share Links' : 'لینک‌های خام سرورها')}</strong>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn ghost small" id="subsh-copy-plain">${ICONS.copy} ${esc(isEn ? 'Copy Links' : 'کپی لینک‌ها')}</button>
                    <button type="button" class="btn ghost small" id="subsh-dl-plain">${ICONS.download} ${esc(isEn ? 'Download .txt' : 'دانلود .txt')}</button>
                  </div>
                </div>
                <textarea class="input ltr" rows="4" readonly style="font-size:11px">${esc(revealUrl ? data.plainLinks : '••••••••••••••••••••••••')}</textarea>
              </div>
              <div>
                <button type="button" class="btn ghost small" id="subsh-toggle-mask">${esc(revealUrl ? (isEn ? 'Hide Values' : 'مخفی کردن مقادیر') : (isEn ? 'Reveal Values' : 'نمایش مقادیر'))}</button>
              </div>
            ` : `<div class="empty-box">${esc(isEn ? 'No shareable raw configs found in this subscription.' : 'کانفیگ قابل اشتراکی در این اشتراک پیدا نشد.')}</div>`}
          </div>
        ` : ''}

        ${tab === 'text' ? `
          <div style="display:flex;flex-direction:column;gap:10px">
            <div class="caption" style="margin:0">${esc(isEn ? 'Ready-to-send message including subscription name, primary link, and backup mirrors:' : 'متن آماده ارسال شامل نام اشتراک، لینک اصلی و آینه‌های پشتیبان:')}</div>
            <textarea class="input ltr" rows="6" readonly style="font-size:12px">${esc(revealUrl ? data.shareText : '••••••••••••••••••••••••')}</textarea>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn primary small" id="subsh-copy-text">${ICONS.copy} ${esc(isEn ? 'Copy Message' : 'کپی متن آماده')}</button>
              <button type="button" class="btn ghost small" id="subsh-toggle-mask">${esc(revealUrl ? (isEn ? 'Hide' : 'مخفی کردن') : (isEn ? 'Reveal' : 'نمایش'))}</button>
            </div>
            ${data.mirrorUrls && data.mirrorUrls.length ? `<div class="caption">${esc(isEn ? `${data.mirrorUrls.length} backup mirror(s) included.` : `${fmtNum(data.mirrorUrls.length)} آینه جایگزین در متن گنجانده شده است.`)}</div>` : ''}
          </div>
        ` : ''}
      `;

      $$('[data-subsh-tab]', bodyEl).forEach((btn) => btn.addEventListener('click', () => {
        tab = btn.dataset.subshTab;
        draw();
      }));
      $('#subsh-qr-mode', bodyEl)?.addEventListener('change', (e) => {
        qrMode = e.target.value;
        draw();
      });
      $('#subsh-toggle-mask', bodyEl)?.addEventListener('click', () => {
        revealUrl = !revealUrl;
        draw();
      });
      $('#subsh-copy-active', bodyEl)?.addEventListener('click', () => {
        if (activeEntry.value) copyText(activeEntry.value);
      });
      $$('[data-subsh-dl]', bodyEl).forEach((btn) => btn.addEventListener('click', () => {
        const hit = dlEntries.find((x) => x.key === btn.dataset.subshDl);
        if (hit && hit.value) copyText(hit.value);
      }));
      $('#subsh-open-studio', bodyEl)?.addEventListener('click', () => {
        window.SayebanQRStudio.openStudio({
          id: data.id,
          name: data.name,
          protocol: 'SUB',
          host: isEn ? `${data.count} configs` : `${fmtNum(data.count)} کانفیگ`,
          raw: activeEntry.value,
          sybLocked: false,
        }, { copyText, toast, masked: !revealUrl });
      });
      $('#subsh-copy-b64', bodyEl)?.addEventListener('click', () => copyText(data.base64Bundle));
      $('#subsh-dl-b64', bodyEl)?.addEventListener('click', () => {
        dlTextFile(data.base64Bundle, `${safeFileBase}-sub-base64.txt`);
        toast(isEn ? 'Base64 file downloaded' : 'فایل اشتراک Base64 دانلود شد', 'ok');
      });
      $('#subsh-copy-plain', bodyEl)?.addEventListener('click', () => copyText(data.plainLinks));
      $('#subsh-dl-plain', bodyEl)?.addEventListener('click', () => {
        dlTextFile(data.plainLinks, `${safeFileBase}-links.txt`);
        toast(isEn ? 'Links file downloaded' : 'فایل لینک‌ها دانلود شد', 'ok');
      });
      $('#subsh-copy-text', bodyEl)?.addEventListener('click', () => copyText(data.shareText));
    };

    draw();
  }

  /* ------------------------------- Rules View ------------------------------ */
  function renderRules() {
    const root = $('#rules-root');
    if (!root || !state.S) return;
    const R = state.S.rules || {};
    if (!state.ruleSetsStatus) {
      api('GET', '/api/rules/sets-status').then((r) => {
        state.ruleSetsStatus = r.items || [];
        if (state.view === 'rules') renderRules();
      }).catch(() => {});
    }
    if (!state.rulePresets) {
      api('GET', '/api/rules/presets').then((r) => {
        state.rulePresets = r.presets || [];
        if (state.view === 'rules') renderRules();
      }).catch(() => {});
    }
    const sets = state.ruleSetsStatus || [];
    const rulePresets = state.rulePresets || [];
    const splitDns = (state.S.settings && state.S.settings.splitDns) || {};
    const lang = I18N.getLang();
    root.innerHTML = `
      <div class="grid-2">
        <section class="card">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.route} ${esc(t('rules.title'))}</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn ghost small" id="rl-export-json">${ICONS.copy} ${esc(lang === 'en' ? 'Export JSON' : 'خروجی JSON')}</button>
              <label class="btn ghost small" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">
                ${ICONS.plus} ${esc(lang === 'en' ? 'Import JSON' : 'ورود JSON')}
                <input type="file" id="rl-import-json" accept=".json" hidden>
              </label>
            </div>
          </div>
          ${rulePresets.length ? `
            <div style="margin-bottom:12px">
              <div class="caption" style="margin-bottom:6px">${esc(lang === 'en' ? 'Quick rule presets (one click):' : 'قالب‌های آماده مسیریابی (یک کلیک):')}</div>
              <div class="rule-preset-grid">
                ${rulePresets.map((pr) => `
                  <button type="button" class="rule-preset-chip" data-rl-preset="${esc(pr.id)}" title="${esc(pr.domains.slice(0, 6).join(', '))}">
                    <strong>${esc(lang === 'en' ? pr.nameEn : pr.nameFa)}</strong>
                    <small class="ltr">${esc(pr.action.toUpperCase())} · ${fmtNum(pr.domains.length)}</small>
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <label class="check-row"><input type="checkbox" id="rl-iran" ${R.iranDirect ? 'checked' : ''}><span>${esc(t('rules.iranDirect'))}</span></label>
          <label class="check-row"><input type="checkbox" id="rl-ads" ${R.adBlock ? 'checked' : ''}><span>${esc(t('rules.adBlock'))}</span></label>
          <label class="field"><span>${esc(t('rules.directDomains'))}</span><textarea class="input ltr" id="rl-direct" rows="4">${esc((R.directDomains || []).join('\n'))}</textarea></label>
          <label class="field"><span>${esc(t('rules.proxyDomains'))}</span><textarea class="input ltr" id="rl-proxy" rows="4">${esc((R.proxyDomains || []).join('\n'))}</textarea></label>
          <label class="field"><span>${esc(t('rules.blockDomains'))}</span><textarea class="input ltr" id="rl-block" rows="3">${esc((R.blockDomains || []).join('\n'))}</textarea></label>
          <button type="button" class="btn primary" id="rl-save">${esc(t('common.save'))}</button>

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-soft)">
            <div class="card-head-row" style="margin-bottom:8px">
              <strong style="font-size:12.5px">${esc(lang === 'en' ? 'Split-DNS Profiles (3 Cores)' : 'پروفایل Split-DNS (سازگار با هر ۳ هسته)')}</strong>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px">
              <label class="check-row" style="margin:0"><input type="checkbox" id="sdns-enabled" ${splitDns.enabled ? 'checked' : ''}><span>${esc(lang === 'en' ? 'Enable Split-DNS' : 'فعال‌سازی Split-DNS')}</span></label>
              <label class="check-row" style="margin:0"><input type="checkbox" id="sdns-cache" ${splitDns.cacheEnabled !== false ? 'checked' : ''}><span>${esc(lang === 'en' ? 'DNS Cache' : 'حافظه کش DNS')}</span></label>
            </div>
            <div class="ed-grid">
              <label class="field"><span>${esc(lang === 'en' ? 'Domestic / Iran DNS' : 'DNS داخلی (ایران)')}</span><input class="input ltr" id="sdns-domestic" value="${esc(splitDns.domesticDns || '178.22.122.100')}"></label>
              <label class="field"><span>${esc(lang === 'en' ? 'Default Remote DNS' : 'DNS پیش‌فرض خارجی')}</span><input class="input ltr" id="sdns-default" value="${esc(splitDns.defaultDns || '1.1.1.1')}"></label>
              <label class="field"><span>${esc(lang === 'en' ? 'AI DNS' : 'DNS سرویس‌های AI')}</span><input class="input ltr" id="sdns-ai" value="${esc(splitDns.aiDns || '1.1.1.1')}"></label>
              <label class="field"><span>${esc(lang === 'en' ? 'Streaming DNS' : 'DNS استریم')}</span><input class="input ltr" id="sdns-streaming" value="${esc(splitDns.streamingDns || '8.8.8.8')}"></label>
              <label class="field"><span>${esc(lang === 'en' ? 'Work DNS' : 'DNS کاری')}</span><input class="input ltr" id="sdns-work" value="${esc(splitDns.workDns || '9.9.9.9')}"></label>
              <label class="field"><span>${esc(lang === 'en' ? 'Work Domains' : 'دامنه‌های کاری')}</span><input class="input ltr" id="sdns-work-domains" value="${esc((splitDns.workDomains || []).join(', '))}" placeholder="corp.example.com, gitlab.com"></label>
            </div>
            <button type="button" class="btn ghost small" id="sdns-save">${ICONS.shield} ${esc(lang === 'en' ? 'Save Split-DNS' : 'ذخیره Split-DNS')}</button>
          </div>

          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-soft)">
            <div class="card-head-row" style="margin-bottom:8px">
              <strong style="font-size:12.5px">${esc(t('rules.ruleSetsTitle'))}</strong>
              <button type="button" class="btn ghost small" id="rl-upd-sets" ${state.busy.ruleSets ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('rules.updateSetsBtn'))}</button>
            </div>
            <div class="dest-chips">
              ${sets.map((s) => `<span class="dest-chip ltr">${esc(s.tag)} · ${esc(s.cached ? `${t('rules.setsCached')} (${formatBytes(s.size)})` : t('rules.setsRemote'))}</span>`).join('')}
            </div>
          </div>
        </section>

        <div style="display:flex;flex-direction:column;gap:16px">
          <section class="card">
            <div class="card-head-row">
              <h3 class="card-title">${ICONS.server} ${esc(t('rules.appRules'))}</h3>
              <button type="button" class="btn ghost small" id="app-pick-btn">${ICONS.refresh} ${esc(t('rules.pickProcess'))}</button>
            </div>
            <div style="display:flex;gap:8px;margin-bottom:12px">
              <input class="input ltr" id="app-proc" placeholder="${esc(t('rules.appProcessPlaceholder'))}">
              <select class="input select-compact" id="app-action">
                <option value="proxy">Proxy</option>
                <option value="direct">Direct</option>
                <option value="block">Block</option>
              </select>
              <button type="button" class="btn primary small" id="app-add">${esc(t('rules.addAppRule'))}</button>
            </div>
            ${state.showProcPicker ? `
              <div class="proc-picker">
                ${!state.processes
                  ? `<span class="caption">${esc(t('rules.loadingProcs'))}</span>`
                  : [...(state.processes.running || []), ...(state.processes.common || [])].slice(0, 40).map((p) => `<button type="button" class="proc-chip" data-pick-proc="${esc(p)}">${esc(p)}</button>`).join('')
                }
              </div>
            ` : ''}
            <div class="node-list">
              ${(R.appRules || []).map((ar) => `
                <div class="node-row" style="padding:8px 11px">
                  <span class="ltr">${esc(ar.process)}</span>
                  <div style="display:flex;gap:8px;align-items:center">
                    <span class="proto-tag">${esc(ar.action)}</span>
                    <button type="button" class="icon-btn is-danger" data-del-app="${esc(ar.id)}">${ICONS.trash}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </section>

          <section class="card">
            <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('rules.simulatorTitle'))}</h3></div>
            <div style="display:flex;gap:8px">
              <input class="input ltr" id="sim-host" placeholder="${esc(t('rules.simHost'))}">
              <input class="input ltr" id="sim-proc" placeholder="${esc(t('rules.simProc'))}">
              <button type="button" class="btn ghost small" id="sim-run">${esc(t('rules.simBtn'))}</button>
            </div>
            ${state.simResult ? `<div class="caption" style="margin-top:10px;color:var(--teal)"><strong>${esc(state.simResult.route)}</strong>: ${esc(state.simResult.reason)}</div>` : ''}
          </section>

          ${(() => {
            const flow = (state.S.settings && state.S.settings.flowRouting) || {};
            const allNodes = state.S.nodes || [];
            const optsHtml = (curVal) => [
              `<option value="auto" ${curVal === 'auto' ? 'selected' : ''}>⚡ Auto (URLTest)</option>`,
              `<option value="warp" ${curVal === 'warp' ? 'selected' : ''}>☁ WARP</option>`,
              `<option value="tor" ${curVal === 'tor' ? 'selected' : ''}>🧅 Tor</option>`,
              ...allNodes.map((n) => `<option value="node-${esc(n.id)}" ${curVal === `node-${n.id}` ? 'selected' : ''}>${esc(n.name)}</option>`),
            ].join('');
            return `
              <section class="card">
                <div class="card-head-row"><h3 class="card-title">${ICONS.route} ${esc(t('rules.flowTitle'))}</h3></div>
                <label class="check-row"><input type="checkbox" id="flow-enable" ${flow.enabled ? 'checked' : ''}><span>${esc(t('rules.flowEnable'))}</span></label>
                <div class="ed-grid">
                  <label class="field"><span>${esc(t('rules.flowInteractive'))}</span><select class="input" id="flow-interactive">${optsHtml(flow.interactiveTag || 'auto')}</select></label>
                  <label class="field"><span>${esc(t('rules.flowBulk'))}</span><select class="input" id="flow-bulk">${optsHtml(flow.bulkTag || 'auto')}</select></label>
                </div>
                <div class="ed-grid">
                  <label class="field"><span>${esc(t('rules.flowInteractiveDomains'))}</span><textarea class="input ltr" id="flow-inter-domains" rows="3">${esc((flow.interactiveDomains || []).join('\n'))}</textarea></label>
                  <label class="field"><span>${esc(t('rules.flowBulkDomains'))}</span><textarea class="input ltr" id="flow-bulk-domains" rows="3">${esc((flow.bulkDomains || []).join('\n'))}</textarea></label>
                </div>
                <button type="button" class="btn primary small" id="flow-save">${esc(t('common.save'))}</button>
              </section>
            `;
          })()}
        </div>
      </div>
    `;

    $('#rl-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/rules', {
          iranDirect: $('#rl-iran', root).checked,
          adBlock: $('#rl-ads', root).checked,
          directDomains: $('#rl-direct', root).value,
          proxyDomains: $('#rl-proxy', root).value,
          blockDomains: $('#rl-block', root).value,
        });
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-rl-preset]', root).forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api('POST', '/api/rules/apply-preset', { id: btn.dataset.rlPreset });
          if (res.state) state.S = res.state;
          toast(lang === 'en' ? `Preset applied: ${res.preset.nameEn}` : `قالب «${res.preset.nameFa}» اعمال شد`, 'ok');
          renderRules();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#rl-export-json', root)?.addEventListener('click', async () => {
      try {
        const res = await api('GET', '/api/rules/export');
        const blob = new Blob([JSON.stringify(res.data || res, null, 2)], { type: 'application/json;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `sayeban-rules-v${(state.S.app && state.S.app.version) || '2.0.0'}.json`;
        a.click();
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#rl-import-json', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const raw = await file.text();
        const data = JSON.parse(raw);
        const res = await api('POST', '/api/rules/import', { data });
        if (res.state) state.S = res.state;
        toast(t('common.success'), 'ok');
        renderRules();
      } catch (err) { toast(err.message || 'Invalid JSON', 'err'); }
      finally { e.target.value = ''; }
    });
    $('#sdns-save', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/pro/split-dns', {
          enabled: $('#sdns-enabled', root).checked,
          cacheEnabled: $('#sdns-cache', root).checked,
          domesticDns: $('#sdns-domestic', root).value.trim(),
          defaultDns: $('#sdns-default', root).value.trim(),
          aiDns: $('#sdns-ai', root).value.trim(),
          streamingDns: $('#sdns-streaming', root).value.trim(),
          workDns: $('#sdns-work', root).value.trim(),
          workDomains: $('#sdns-work-domains', root).value.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean),
        });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? 'Split-DNS saved' : 'تنظیمات Split-DNS ذخیره و اعمال شد', 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#flow-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            flowRouting: {
              enabled: $('#flow-enable', root).checked,
              interactiveTag: $('#flow-interactive', root).value,
              bulkTag: $('#flow-bulk', root).value,
              interactiveDomains: $('#flow-inter-domains', root).value,
              bulkDomains: $('#flow-bulk-domains', root).value,
            },
          },
        });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#rl-upd-sets', root)?.addEventListener('click', async () => {
      state.busy.ruleSets = true;
      renderRules();
      try {
        const res = await api('POST', '/api/rules/update-sets', {});
        toast(`${fmtNum((res.updated || []).length)} ${t('common.success')}`, 'ok');
        const stRes = await api('GET', '/api/rules/sets-status');
        state.ruleSetsStatus = stRes.items || [];
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.ruleSets = false;
        renderRules();
      }
    });
    $('#app-pick-btn', root)?.addEventListener('click', async () => {
      state.showProcPicker = !state.showProcPicker;
      renderRules();
      if (state.showProcPicker) {
        try {
          state.processes = await api('GET', '/api/processes');
          renderRules();
        } catch {}
      }
    });
    $$('[data-pick-proc]', root).forEach((b) => {
      b.addEventListener('click', () => {
        if ($('#app-proc', root)) $('#app-proc', root).value = b.dataset.pickProc;
      });
    });
    $('#app-add', root)?.addEventListener('click', async () => {
      const proc = ($('#app-proc', root).value || '').trim();
      const action = $('#app-action', root).value;
      if (!proc) return;
      try {
        await api('POST', '/api/app-rules', { process: proc, action });
        renderRules();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-del-app]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('DELETE', `/api/app-rules/${b.dataset.delApp}`);
        renderRules();
      });
    });
    $('#sim-run', root)?.addEventListener('click', async () => {
      const res = await api('POST', '/api/rules/simulate', {
        host: $('#sim-host', root).value,
        process: $('#sim-proc', root).value,
      });
      state.simResult = res;
      renderRules();
    });
  }

  /* ---------------------------- Diagnostics View --------------------------- */
  function renderDiagnostics() {
    const root = $('#diag-root');
    if (!root || !state.S) return;
    const S = state.S;
    const job = state.job;
    const lang = I18N.getLang();
    const net = S.network || { networkKey: 'default', iface: 'default', subnet: 'local' };
    const ispProfiles = (S.settings && S.settings.ispProfiles) || {};
    const activeNode = (S.nodes || []).find((n) => n.id === S.selected) || (S.nodes || [])[0] || null;
    const defDpiHost = (activeNode && activeNode.host) || '1.1.1.1';
    const defDpiSni = (activeNode && activeNode.outbound && activeNode.outbound.tls && activeNode.outbound.tls.server_name) || 'www.cloudflare.com';
    const throttledList = (S.nodes || [])
      .map((n) => ({ n, r: (S.results && S.results[n.id]) || {} }))
      .filter(({ r }) => r.throttled || (Array.isArray(r.speedCurve) && r.speedCurve.length > 0));

    const dTab = state.diagTab || 'speed';
    root.innerHTML = `
      <div class="v34-subtabs" style="margin-bottom:14px">
        <button type="button" class="seg-pill-btn ${dTab === 'speed' ? 'is-active' : ''}" data-diag-tab="speed">${esc(lang === 'en' ? 'Speed & Ping' : 'سرعت و پینگ')}</button>
        <button type="button" class="seg-pill-btn ${dTab === 'bypass' ? 'is-active' : ''}" data-diag-tab="bypass">${esc(lang === 'en' ? 'DPI Bypass & Rescue' : 'دور زدن فیلترینگ و DPI')}</button>
        <button type="button" class="seg-pill-btn ${dTab === 'network' ? 'is-active' : ''}" data-diag-tab="network">${esc(lang === 'en' ? 'Canary & Network Tools' : 'Canary و ابزارهای شبکه')}</button>
      </div>

      <div data-diag-panel="speed" ${dTab !== 'speed' ? 'hidden' : ''}>
      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('diag.title'))}</h3></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn primary" id="dg-tcp">${esc(t('diag.runTcp'))}</button>
          <button type="button" class="btn ghost" id="dg-real">${esc(t('diag.runReal'))}</button>
          <button type="button" class="btn ghost" id="dg-speed">${esc(t('diag.runSpeed'))}</button>
          <button type="button" class="btn ghost" id="dg-real-speed">${ICONS.activity} ${esc(lang === 'en' ? 'Real Probe (~512 KB)' : 'تست واقعی سرعت (~512 KB)')}</button>
          <button type="button" class="btn ghost" id="dg-advping">${esc(t('diag.runAdvPing'))}</button>
          <button type="button" class="btn ghost" id="dg-net">${esc(t('diag.runNetwork'))}</button>
          ${job && job.running ? `<button type="button" class="btn danger-ghost" id="dg-cancel">${esc(t('diag.cancelJob'))}</button>` : ''}
        </div>
        ${job && job.running ? `<div class="caption" style="margin-top:10px;color:var(--teal)">${fmtNum(job.done)} / ${fmtNum(job.total)}</div>` : ''}
        ${state.advPing ? `
          <div class="kpi-strip" style="margin-top:14px">
            <div class="kpi-tile"><span class="kpi-label">Min</span><strong class="kpi-val ltr">${state.advPing.min ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Avg</span><strong class="kpi-val ltr">${state.advPing.avg ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Jitter</span><strong class="kpi-val ltr">${state.advPing.jitter ?? '—'} ms</strong></div>
            <div class="kpi-tile"><span class="kpi-label">Loss</span><strong class="kpi-val ltr">${state.advPing.loss ?? 0}%</strong></div>
          </div>
        ` : ''}
        ${state.netCheck ? `
          <div class="kpi-strip" style="margin-top:14px">
            <div class="kpi-tile"><span class="kpi-label">Cloudflare TCP</span><strong class="kpi-val ltr">${state.netCheck.tcp && state.netCheck.tcp.ok ? `${state.netCheck.tcp.ms} ms` : 'Fail'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">DNS IPv4</span><strong class="kpi-val">${state.netCheck.dns ? 'OK' : 'Fail'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">DNS IPv6</span><strong class="kpi-val">${state.netCheck.dnsV6 ? 'OK' : 'N/A'}</strong></div>
            <div class="kpi-tile"><span class="kpi-label">IPv6 Connectivity</span><strong class="kpi-val">${state.netCheck.ipv6 ? 'OK' : 'N/A'}</strong></div>
          </div>
        ` : ''}
        ${throttledList.length ? `
          <div class="node-list" style="margin-top:14px">
            ${throttledList.slice(0, 5).map(({ n, r }) => `
              <div class="node-row" style="padding:8px 12px">
                <div>
                  <strong>${esc(n.name)}</strong>
                  ${r.throttled ? `<span class="badge-warn" style="margin-inline-start:6px">${esc(t('configs.throttledBadge'))} (${fmtNum(r.decayRatio || 0)}%)</span>` : ''}
                </div>
                <span class="caption ltr">${r.speed ? `${esc(r.speed.downMbps)} Mbps` : ''} · Decay: ${fmtNum(r.decayRatio || 0)}%</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </section>
      </div>

      <div data-diag-panel="bypass" ${dTab !== 'bypass' ? 'hidden' : ''}>
      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.shield} ${esc(lang === 'en' ? 'Rescue & Anti-Filtering Toolkit' : 'ابزارهای دور زدن فیلترینگ و نجات اتصال')}</h3>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn primary small" id="dg-rescue">${ICONS.shield} ${esc(lang === 'en' ? 'Comprehensive Rescue Test' : 'تست همه‌جانبه سرور منتخب')}</button>
          <button type="button" class="btn ghost small" id="dg-slipnet-dns">${ICONS.globe} ${esc(lang === 'en' ? 'SlipNet DNS Scanner' : 'اسکنر DNS (SlipNet)')}</button>
          <button type="button" class="btn ghost small" id="dg-cdn">${ICONS.globe} ${esc(t('configs.cleanIpBtn'))}</button>
          <button type="button" class="btn ghost small" id="dg-sni">${ICONS.shield} ${esc(t('diag.runSni'))}</button>
        </div>
      </section>

      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.shield} ${esc(t('diag.dpiTitle'))}</h3>
          <span class="nav-badge ltr">${esc(net.networkKey)} · ${esc(net.iface)}</span>
        </div>
        <p class="caption" style="margin-top:0">${esc(t('diag.dpiSub'))}</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <input class="input ltr" id="dpi-host" style="flex:1;min-width:180px" value="${esc(defDpiHost)}" placeholder="${esc(t('diag.dpiHostPlaceholder'))}">
          <input class="input ltr" id="dpi-sni" style="flex:1;min-width:200px" value="${esc(defDpiSni)}" placeholder="${esc(t('diag.dpiSniPlaceholder'))}">
          <button type="button" class="btn primary small" id="dpi-run-apply" ${state.busy.dpi ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.dpiRun'))}</button>
          <button type="button" class="btn ghost small" id="dpi-run-only" ${state.busy.dpi ? 'disabled' : ''}>${esc(t('diag.dpiRunOnly'))}</button>
          <button type="button" class="btn ghost small" id="geo-isp-capture-btn">${ICONS.plus} ${esc(t('diag.geoIspCapture'))}</button>
          <button type="button" class="btn ghost small" id="geo-isp-apply-btn">${ICONS.shield} ${esc(t('diag.geoIspApply'))}</button>
        </div>
        ${state.dpiProbe ? `
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;align-items:center">
            <span class="proto-tag">DPI: ${esc(state.dpiProbe.dpiType)}</span>
            <span class="badge-ok">${esc(t('diag.dpiBestLabel'))}: ${esc(state.dpiProbe.recommended.fragmentPreset)} (${esc(state.dpiProbe.recommended.fragmentFallbackDelay)})</span>
            ${state.dpiProbe.recommended.recordFragment ? `<span class="nav-badge">Record Fragment</span>` : ''}
          </div>
          <div class="node-list" style="margin-bottom:10px">
            ${(state.dpiProbe.strategies || []).map((st) => `
              <div class="node-row" style="padding:7px 11px">
                <span>${esc(lang === 'en' ? st.labelEn : st.labelFa)}</span>
                <div style="display:flex;gap:8px;align-items:center">
                  <span class="caption ltr">${esc(st.stage || '')}</span>
                  <span class="ping-badge ${st.ok ? 'is-good' : 'is-bad'} ltr">${st.ok ? `${st.elapsedMs} ms` : (st.reason || 'blocked')}</span>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${Object.keys(ispProfiles).length ? `
          <div class="dest-chips">
            ${Object.entries(ispProfiles).map(([k, p]) => `
              <button type="button" class="dest-chip ltr" data-apply-dpi-prof="${esc(k)}" style="cursor:pointer">
                ${esc(k)}: ${esc(p.fragmentPreset || 'standard')} (${esc(p.dpiType || '')})
              </button>
            `).join('')}
          </div>
        ` : ''}
      </section>
      </div>

      <div data-diag-panel="network" ${dTab !== 'network' ? 'hidden' : ''}>
      <section class="card" style="margin-bottom:16px">
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.activity} ${esc(lang === 'en' ? 'Network Utilities & Shortcuts' : 'ابزارهای سریع شبکه')}</h3>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px">
          <button type="button" class="btn primary small" id="dg-bench">${ICONS.route} ${esc(t('diag.runRouteBench'))}</button>
          <button type="button" class="btn ghost small" id="dg-go-monitor">${ICONS.activity} ${esc(lang === 'en' ? 'Open Traffic Monitor (PCAP)' : 'بازکردن پایشگر ترافیک (PCAP)')}</button>
          <button type="button" class="btn ghost small" id="dg-go-binaries">${ICONS.download} ${esc(lang === 'en' ? 'Open Binary Center' : 'مرکز دانلود باینری‌ها')}</button>
        </div>
      </section>

      ${(() => {
        if (state.canaryHistory === null) {
          state.canaryHistory = [];
          api('GET', '/api/canary/history').then((r) => {
            state.canaryHistory = r.timeline || [];
            if (state.view === 'diagnostics') renderDiagnostics();
          }).catch(() => {});
        }
        const timeline = (state.canaryHistory && state.canaryHistory.length) ? state.canaryHistory : (S.canaryLatest ? [S.canaryLatest] : []);
        const latest = timeline.length ? timeline[timeline.length - 1] : S.canaryLatest;
        const sla = S.operatorSlaSummary || { networkKey: net.networkKey, subs: [], nodes: [], bestNodeId: null };
        const slaNodes = (sla.nodes || []).filter((x) => x.checks > 0).slice(0, 6);
        const slaSubs = (sla.subs || []).filter((x) => x.checks > 0).slice(0, 4);

        return `
          <div class="grid-2" style="margin-bottom:16px">
            <section class="card">
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.globe} ${esc(t('diag.canaryTitle'))}</h3>
                <button type="button" class="btn primary small" id="canary-scan-btn" ${state.busy.canary ? 'disabled' : ''}>
                  ${ICONS.refresh} ${esc(state.busy.canary ? t('diag.canaryScanning') : t('diag.canaryScan'))}
                </button>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('diag.canarySub'))}</p>
              ${latest ? `
                <div class="kpi-strip" style="margin-bottom:10px">
                  <div class="kpi-tile"><span class="kpi-label">QUIC / 443</span><strong class="kpi-val ${latest.quic443 ? 'is-good' : 'is-bad'} ltr">${latest.quic443 ? `${fmtNum(latest.quic443Ms || 0)} ms` : 'Drop'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">DoQ / 853</span><strong class="kpi-val ${latest.doq853 ? 'is-good' : 'is-bad'} ltr">${latest.doq853 ? `${fmtNum(latest.doq853Ms || 0)} ms` : 'Drop'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">DoH</span><strong class="kpi-val ${latest.dohOk ? 'is-good' : 'is-bad'} ltr">${latest.dohOk ? `${fmtNum(latest.dohMs || 0)} ms` : 'Fail'}</strong></div>
                  <div class="kpi-tile"><span class="kpi-label">ECH / TLS</span><strong class="kpi-val ltr">${latest.echAvailable ? 'ECH' : 'No-ECH'} · ${latest.tls443 ? 'OK' : 'Blk'}</strong></div>
                </div>
              ` : ''}
              ${timeline.length ? `
                <div class="node-list">
                  ${[...timeline].reverse().slice(0, 5).map((item) => `
                    <div class="node-row" style="padding:7px 11px">
                      <div>
                        <span class="caption ltr">${esc(new Date(item.timestamp).toLocaleTimeString())} · ${esc(item.networkKey)}</span>
                        ${(item.shifts && item.shifts.length) ? `<span class="badge-danger" style="margin-inline-start:6px">${esc(t('diag.canaryShift'))}: ${esc(item.shifts.join(', '))}</span>` : ''}
                      </div>
                      <span class="caption ltr">QUIC:${item.quic443 ? '✓' : '✕'} DoH:${item.dohOk ? '✓' : '✕'} TLS:${item.tls443 ? '✓' : '✕'}</span>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </section>

            <section class="card">
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.sliders} ${esc(t('diag.slaTitle'))}</h3>
                <button type="button" class="btn ghost small" id="sla-switch-btn" ${!sla.bestNodeId ? 'disabled' : ''}>${ICONS.zap} ${esc(t('diag.slaSwitchBest'))}</button>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('diag.slaSub'))} · <span class="ltr">${esc(sla.networkKey)}</span></p>
              ${(!slaNodes.length && !slaSubs.length) ? `<div class="caption">${esc(t('diag.slaEmpty'))}</div>` : `
                ${slaSubs.length ? `
                  <div class="dest-chips" style="margin-bottom:10px">
                    ${slaSubs.map((s) => `<span class="dest-chip ltr">${esc(s.name)}: SLA ${fmtNum(s.score)}/100</span>`).join('')}
                  </div>
                ` : ''}
                <div class="node-list">
                  ${slaNodes.map((n) => {
                    const cls = n.score >= 75 ? 'badge-ok' : n.score >= 45 ? 'badge-warn' : 'badge-danger';
                    const avail = Math.round((n.successes / Math.max(1, n.checks)) * 100);
                    return `
                      <div class="node-row" style="padding:7px 11px">
                        <div>
                          <strong>${esc(n.name)}</strong>
                          ${n.throttledCount ? `<span class="badge-warn" style="margin-inline-start:6px">${esc(t('configs.throttledBadge'))}×${fmtNum(n.throttledCount)}</span>` : ''}
                        </div>
                        <div style="display:flex;gap:8px;align-items:center">
                          <span class="caption ltr">${fmtNum(avail)}%${n.avgDelayMs ? ` · ${fmtNum(n.avgDelayMs)}ms` : ''}</span>
                          <span class="${cls} ltr">${fmtNum(n.score)}/100</span>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </section>
          </div>
        `;
      })()}
      </div>

      <section class="card" style="margin-bottom:16px" ${dTab !== 'bypass' ? 'hidden' : ''}>
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.shield} ${esc(t('diag.realityTitle'))}</h3>
          <button type="button" class="btn primary small" id="real-scan-btn" ${state.busy.reality ? 'disabled' : ''}>
            ${ICONS.zap} ${esc(state.busy.reality ? t('diag.realityScanning') : t('diag.realityScan'))}
          </button>
        </div>
        <p class="caption" style="margin-top:0">${esc(t('diag.realitySub'))}</p>
        <div class="ed-grid" style="margin-bottom:10px">
          <label class="field">
            <span>${esc(t('diag.realityCandidates'))}</span>
            <input class="input ltr" id="real-cands" value="${esc(state.realityCandsInput || 'www.microsoft.com, www.apple.com, addons.mozilla.org, dl.google.com, speed.cloudflare.com, yahoo.com')}">
          </label>
          <label class="field">
            <span>${esc(t('diag.realityApplyNode'))}</span>
            <div style="display:flex;gap:8px">
              <select class="input" id="real-node">
                <option value="">—</option>
                ${(S.nodes || []).map((n) => `<option value="${esc(n.id)}" ${S.selected === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
              </select>
              <button type="button" class="btn ghost small" id="real-apply-btn" ${state.busy.reality ? 'disabled' : ''}>${esc(t('diag.realityApplyBtn'))}</button>
            </div>
          </label>
        </div>
        <label class="check-row" style="margin-bottom:10px">
          <input type="checkbox" id="real-apply-dest">
          <span>${esc(t('diag.realityApplyDest'))}</span>
        </label>
        ${Array.isArray(state.realityScan) && state.realityScan.length ? `
          <div class="dest-chips">
            ${state.realityScan.map((r) => `
              <button type="button" class="dest-chip ltr" data-use-reality-sni="${esc(r.sni)}" style="cursor:pointer;${r.realityReady ? 'border-color:rgba(45,212,191,0.55)' : ''}">
                ${r.realityReady ? '✓' : '✕'} ${esc(r.sni)} · ${r.ok ? `${fmtNum(r.ms)}ms` : 'fail'}${r.alpn ? ` · ${esc(r.alpn)}` : ''}${r.protocol ? ` · ${esc(r.protocol)}` : ''}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </section>

      ${renderAdvisorCardHtml()}
    `;
    $$('[data-diag-tab]', root).forEach((b) => {
      b.addEventListener('click', () => { state.diagTab = b.dataset.diagTab; renderDiagnostics(); });
    });
    $('#dg-tcp', root)?.addEventListener('click', () => api('POST', '/api/test/tcp', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-real', root)?.addEventListener('click', () => api('POST', '/api/test/real', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-speed', root)?.addEventListener('click', () => api('POST', '/api/test/speed', {}).catch((e) => toast(e.message, 'err')));
    $('#dg-real-speed', root)?.addEventListener('click', async () => {
      const btn = $('#dg-real-speed', root);
      if (btn) btn.disabled = true;
      try {
        const res = await api('POST', '/api/v3/verify-traffic', { measureThroughput: true });
        toast(
          res && res.passed
            ? (res.throughputMbps != null ? `${lang === 'en' ? 'Real speed' : 'سرعت واقعی'}: ${res.throughputMbps} Mbps` : (lang === 'en' ? 'Passed (no Mbps sample)' : 'اتصال سالم بود (نمونه Mbps دریافت نشد)'))
            : (res && (res.summaryFa || res.summary) || 'Failed'),
          res && res.passed ? 'ok' : 'err',
        );
      } catch (err) { toast(err.message, 'err'); }
      finally { if (btn) btn.disabled = false; }
    });
    $('#dg-rescue', root)?.addEventListener('click', () => openRescueModalForSelected());
    $('#dg-slipnet-dns', root)?.addEventListener('click', () => window.SayebanV34UI?.openSlipnetModal({ toast, onImported: () => renderConfigs() }));
    $('#dg-go-monitor', root)?.addEventListener('click', () => switchView('monitor'));
    $('#dg-go-binaries', root)?.addEventListener('click', () => switchView('binaries'));
    $('#dg-cancel', root)?.addEventListener('click', () => api('POST', '/api/test/cancel', {}).catch(() => {}));
    $('#dg-advping', root)?.addEventListener('click', runAdvancedPing);
    $('#dg-cdn', root)?.addEventListener('click', () => openCdnScanModal(null));
    $('#dg-sni', root)?.addEventListener('click', openSniTestModal);
    $('#dg-bench', root)?.addEventListener('click', openRouteBenchmarkModal);
    $('#dg-net', root)?.addEventListener('click', async () => {
      try {
        state.netCheck = await api('POST', '/api/network/check', {});
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    const runDpiProbe = async (apply) => {
      state.busy.dpi = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/dpi/probe', {
          host: ($('#dpi-host', root)?.value || '').trim() || '1.1.1.1',
          port: 443,
          sni: ($('#dpi-sni', root)?.value || '').trim() || 'www.cloudflare.com',
          apply,
        });
        state.dpiProbe = res;
        toast(`${res.dpiType} -> ${res.recommended.fragmentPreset}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.dpi = false;
        renderDiagnostics();
        refreshAdvisor();
      }
    };
    $('#dpi-run-apply', root)?.addEventListener('click', () => runDpiProbe(true));
    $('#dpi-run-only', root)?.addEventListener('click', () => runDpiProbe(false));
    $('#geo-isp-capture-btn', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/geo-isp/capture', {});
        toast(`${t('common.success')} (${(r.profile && r.profile.networkKey) || ''})`, 'ok');
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#geo-isp-apply-btn', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/geo-isp/apply', {});
        toast(r.applied ? t('common.success') : (r.reason || t('common.error')), r.applied ? 'ok' : 'info');
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-apply-dpi-prof]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/dpi/apply-profile', { networkKey: b.dataset.applyDpiProf });
          toast(t('common.success'), 'ok');
          renderDiagnostics();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#canary-scan-btn', root)?.addEventListener('click', async () => {
      state.busy.canary = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/canary/scan', {
          quicHost: ($('#dpi-host', root)?.value || '').trim() || '1.1.1.1',
          sni: ($('#dpi-sni', root)?.value || '').trim() || 'www.cloudflare.com',
        });
        state.canaryHistory = res.timeline || [];
        toast(t('common.success'), 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.canary = false;
        renderDiagnostics();
        refreshAdvisor();
      }
    });
    $('#sla-switch-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/sla/switch-best', {});
        toast(`${t('common.success')}${res.switchedTo ? `: ${res.switchedTo.name}` : ''}`, 'ok');
        renderDiagnostics();
      } catch (err) { toast(err.message, 'err'); }
    });
    const parseRealCands = () => ($('#real-cands', root)?.value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    $('#real-scan-btn', root)?.addEventListener('click', async () => {
      state.realityCandsInput = $('#real-cands', root)?.value || '';
      state.busy.reality = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/tools/reality-scan', { candidates: parseRealCands() });
        state.realityScan = res.results || [];
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.reality = false; renderDiagnostics(); }
    });
    const applyRealitySni = async (explicitSni) => {
      const nodeId = $('#real-node', root)?.value || '';
      if (!nodeId) { toast(t('diag.realityApplyNode'), 'err'); return; }
      state.realityCandsInput = $('#real-cands', root)?.value || '';
      state.busy.reality = true;
      renderDiagnostics();
      try {
        const res = await api('POST', '/api/tools/reality-scan', {
          candidates: parseRealCands(),
          applyNodeId: nodeId,
          applyDest: Boolean($('#real-apply-dest', root)?.checked),
          sni: explicitSni || undefined,
        });
        state.realityScan = res.results || state.realityScan || [];
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.reality = false; renderDiagnostics(); }
    };
    $('#real-apply-btn', root)?.addEventListener('click', () => applyRealitySni(null));
    $$('[data-use-reality-sni]', root).forEach((b) => {
      b.addEventListener('click', () => applyRealitySni(b.dataset.useRealitySni));
    });
    bindAdvisorHandlers(root);
    if (window.SayebanProLab && typeof window.SayebanProLab.renderProLab === 'function') {
      window.SayebanProLab.renderProLab(root, { api, toast, getState: () => state.S, openChangelog: openChangelogModal });
    }
  }

  /* ------------------------------- Logs View ------------------------------- */
  function renderLogs() {
    const tbody = $('#logs-body');
    if (!tbody) return;
    const all = [...state.logs.active, ...state.logs.history];
    const q = ($('#log-search')?.value || '').trim().toLowerCase();
    const st = $('#log-status')?.value || '';
    const rt = $('#log-route')?.value || '';
    const appSel = $('#log-app');
    const selectedApp = appSel ? appSel.value : '';

    const uniqueApps = Array.from(new Set(all.map((it) => it.process).filter(Boolean))).sort();
    if (appSel) {
      const prev = appSel.value;
      appSel.innerHTML = `<option value="">${esc(t('logs.allApps'))}</option>` +
        uniqueApps.map((a) => `<option value="${esc(a)}" ${a === prev ? 'selected' : ''}>${esc(a)}</option>`).join('');
    }

    const statsWrap = $('#logs-stats');
    if (statsWrap) {
      const blockedCount = all.filter((x) => x.blocked || x.status === 'blocked').length;
      const totalBytes = all.reduce((acc, x) => acc + (x.download || 0) + (x.upload || 0), 0);
      statsWrap.innerHTML = `
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.activeConns'))}</span><strong class="kpi-val">${fmtNum(state.logs.active.length)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.totalLogged'))}</span><strong class="kpi-val">${fmtNum(all.length)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.blockedCount'))}</span><strong class="kpi-val">${fmtNum(blockedCount)}</strong></div>
        <div class="kpi-tile"><span class="kpi-label">${esc(t('logs.sessionVol'))}</span><strong class="kpi-val ltr">${esc(formatBytes(totalBytes))}</strong></div>
      `;
    }

    const filtered = all.filter((it) => {
      if (selectedApp && it.process !== selectedApp) return false;
      if (st && it.status !== st) return false;
      if (rt && it.route && it.route.kind !== rt) return false;
      if (q) {
        const hay = `${it.host || ''} ${it.process || ''} ${it.rule || ''} ${it.destinationIP || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.logGroupByApp) {
      const groups = new Map();
      for (const it of filtered) {
        const k = it.process || 'System';
        const g = groups.get(k) || { app: k, count: 0, bytes: 0, lastMs: 0, hosts: new Set(), routes: new Set() };
        g.count += 1;
        g.bytes += (it.download || 0) + (it.upload || 0);
        if ((it.startMs || 0) > g.lastMs) g.lastMs = it.startMs || 0;
        if (it.host) g.hosts.add(it.host);
        if (it.route && it.route.label) g.routes.add(it.route.label);
        groups.set(k, g);
      }
      const rows = Array.from(groups.values()).sort((a, b) => b.bytes - a.bytes);
      tbody.innerHTML = rows.map((g) => `
        <tr>
          <td class="ltr">${esc(g.lastMs ? new Date(g.lastMs).toLocaleTimeString() : '—')}</td>
          <td><strong>${esc(g.app)}</strong></td>
          <td class="ltr">${esc(Array.from(g.hosts).slice(0, 3).join(', ') || '—')}</td>
          <td>${esc(Array.from(g.routes).slice(0, 2).join(', ') || '—')}</td>
          <td>${fmtNum(g.count)} ${esc(t('logs.requestsCount'))}</td>
          <td class="ltr">${esc(formatBytes(g.bytes))}</td>
          <td>—</td>
          <td>${esc(t('active'))}</td>
        </tr>
      `).join('');
      if ($('#log-more')) $('#log-more').hidden = true;
      if ($('#logs-foot-text')) $('#logs-foot-text').textContent = `${fmtNum(rows.length)} / ${fmtNum(filtered.length)}`;
    } else {
      const items = filtered.slice(0, state.logLimit);
      tbody.innerHTML = items.map((it) => `
        <tr>
          <td class="ltr">${esc(new Date(it.startMs || Date.now()).toLocaleTimeString())}</td>
          <td>${esc(it.process || '—')}</td>
          <td class="ltr">${esc(maskHost(it.host || '—'))}:${esc(it.port || '')}</td>
          <td>${esc((it.route && it.route.label) || '—')}</td>
          <td class="ltr">${esc(it.rule || '—')}</td>
          <td class="ltr">${esc(formatBytes((it.download || 0) + (it.upload || 0)))}</td>
          <td class="ltr">${it.durationMs != null ? `${fmtNum(it.durationMs)} ms` : '…'}</td>
          <td>${esc(it.status || '')}</td>
        </tr>
      `).join('');
      if ($('#log-more')) $('#log-more').hidden = filtered.length <= items.length;
      if ($('#logs-foot-text')) $('#logs-foot-text').textContent = `${fmtNum(items.length)} / ${fmtNum(filtered.length)}`;
    }

    const appTotals = new Map();
    for (const it of all) {
      const p = it.process || 'System';
      appTotals.set(p, (appTotals.get(p) || 0) + (it.download || 0) + (it.upload || 0));
    }
    const intel = $('#app-intel');
    if (intel) {
      const topApps = Array.from(appTotals.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
      intel.innerHTML = topApps.length
        ? topApps.map(([name, bytes]) => `<span class="dest-chip ltr">${esc(name)} · ${esc(formatBytes(bytes))}</span>`).join('')
        : esc(t('logs.collecting'));
    }
  }

  function renderUnblockerCardHtml(prefix = 'dash') {
    const S = state.S || {};
    const ub = S.unblocker || {};
    const cfg = (S.settings && S.settings.dpiUnblocker) || {};
    const running = ub.status === 'running';
    const preset = ub.preset || cfg.preset || 'balanced';
    const doh = ub.dohServer || cfg.dohServer || '1.1.1.1';
    const port = ub.port || cfg.port || 2089;
    const setSys = cfg.setSystemProxy !== undefined ? Boolean(cfg.setSystemProxy) : Boolean(ub.systemProxyEnabled);
    const hosts = Array.isArray(ub.lastHosts) ? ub.lastHosts : [];
    const spanAttr = prefix === 'ext' ? 'ed-span2" style="grid-column:1 / -1' : '';
    return `
      <section class="card unblocker-card ${spanAttr ? 'ed-span2' : ''}" ${prefix === 'ext' ? 'style="grid-column:1 / -1"' : ''}>
        <div class="card-head-row">
          <h3 class="card-title">${ICONS.globe} ${esc(t('unblocker.title'))}</h3>
          <span class="top-live-badge ${running ? 'is-up' : ''}"><i></i><span>${esc(running ? `${t('unblocker.statusRunning')} :${port}` : t('unblocker.statusStopped'))}</span></span>
        </div>
        <p class="caption" style="margin-top:0">${esc(t('unblocker.sub'))}</p>
        <div class="ed-grid" style="margin-bottom:8px">
          <label class="field">
            <span>${esc(t('unblocker.presetLabel'))}</span>
            <select class="input" id="${prefix}-ub-preset">
              <option value="balanced" ${preset === 'balanced' ? 'selected' : ''}>${esc(t('unblocker.presetBalanced'))}</option>
              <option value="aggressive" ${preset === 'aggressive' ? 'selected' : ''}>${esc(t('unblocker.presetAggressive'))}</option>
              <option value="ultra_split" ${preset === 'ultra_split' ? 'selected' : ''}>${esc(t('unblocker.presetUltra'))}</option>
            </select>
          </label>
          <label class="field">
            <span>${esc(t('unblocker.dohLabel'))}</span>
            <select class="input ltr" id="${prefix}-ub-doh">
              <option value="1.1.1.1" ${doh === '1.1.1.1' ? 'selected' : ''}>Cloudflare DoH (1.1.1.1)</option>
              <option value="8.8.8.8" ${doh === '8.8.8.8' ? 'selected' : ''}>Google DoH (8.8.8.8)</option>
              <option value="9.9.9.9" ${doh === '9.9.9.9' ? 'selected' : ''}>Quad9 DoH (9.9.9.9)</option>
            </select>
          </label>
          <label class="field">
            <span>${esc(t('unblocker.portLabel'))}</span>
            <input class="input ltr" type="number" min="1024" max="65535" id="${prefix}-ub-port" value="${esc(port)}">
          </label>
          <div class="field" style="justify-content:flex-end">
            <label class="check-row" style="margin:0">
              <input type="checkbox" id="${prefix}-ub-sysproxy" ${setSys ? 'checked' : ''}>
              <span>${esc(t('unblocker.sysProxyChk'))}</span>
            </label>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <button type="button" class="btn ${running ? 'danger-ghost' : 'primary'} small" id="${prefix}-ub-toggle" ${state.busy.unblocker ? 'disabled' : ''}>
            ${ICONS.power} ${esc(running ? t('unblocker.stopBtn') : t('unblocker.startBtn'))}
          </button>
          <button type="button" class="btn ghost small ltr" id="${prefix}-ub-copy">${ICONS.copy} 127.0.0.1:${esc(port)}</button>
          <span class="ping-badge ltr">${esc(t('unblocker.statsConns'))}: ${fmtNum(ub.connectionsTotal || 0)} / ${fmtNum(ub.activeConnections || 0)}</span>
          <span class="ping-badge ltr">${esc(t('unblocker.statsTraffic'))}: ${esc(formatBytes(ub.bytesTransferred || 0))}</span>
        </div>
        ${ub.error ? `<div class="hero-error" style="margin-top:8px">${esc(ub.error)}</div>` : ''}
        ${ub.warning ? `<div class="caption" style="color:var(--warn-text);margin-top:6px">${esc(ub.warning)}</div>` : ''}
        ${hosts.length ? `
          <div style="margin-top:10px">
            <span class="caption" style="display:block;margin-bottom:4px">${esc(t('unblocker.recentHosts'))}:</span>
            <div class="dest-chips">
              ${hosts.slice(0, 6).map((h) => `<span class="dest-chip ltr">${esc(h)}</span>`).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function bindUnblockerCard(root, prefix, rerenderFn) {
    $(`#${prefix}-ub-copy`, root)?.addEventListener('click', () => {
      const p = Number($(`#${prefix}-ub-port`, root)?.value || 2089);
      copyText(`127.0.0.1:${p}`);
    });
    $(`#${prefix}-ub-toggle`, root)?.addEventListener('click', async () => {
      const S = state.S || {};
      const running = Boolean(S.unblocker && S.unblocker.status === 'running');
      state.busy.unblocker = true;
      rerenderFn();
      try {
        if (running) {
          await api('POST', '/api/unblocker/stop', {});
        } else {
          await api('POST', '/api/unblocker/start', {
            preset: $(`#${prefix}-ub-preset`, root)?.value || 'balanced',
            dohServer: $(`#${prefix}-ub-doh`, root)?.value || '1.1.1.1',
            port: Number($(`#${prefix}-ub-port`, root)?.value || 2089),
            setSystemProxy: Boolean($(`#${prefix}-ub-sysproxy`, root)?.checked),
          });
        }
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.unblocker = false; rerenderFn(); }
    });
  }

  /* ---------------------- Extensions View (WARP, Tor, Lock) ---------------- */
  function renderExtensions() {
    const root = $('#ext-root');
    if (!root || !state.S) return;
    const S = state.S;
    const warp = (S.settings && S.settings.warp) || {};
    const tor = S.tor || {};
    const torSet = (S.settings && S.settings.tor) || {};
    const lock = (S.settings && S.settings.securityLock) || {};
    const sidecars = S.sidecars || {};
    const psSt = sidecars.psiphon || {};
    const dnSt = sidecars.dnstt || {};
    const i2St = sidecars.i2p || {};
    const icSt = sidecars.icmp || {};
    const rlSt = sidecars.relay || {};
    const psSet = (S.settings && S.settings.psiphon) || {};
    const dnSet = (S.settings && S.settings.dnstt) || {};
    const icSet = (S.settings && S.settings.icmp) || {};
    const torPresets = S.torBridgePresets || [
      { id: 'snowflake', nameFa: 'Snowflake (WebRTC رایگان)' },
      { id: 'webrtc_turn', nameFa: 'WebRTC STUN/TURN چندمسیره' },
      { id: 'meek', nameFa: 'Meek (CDN Domain Fronting)' },
    ];
    const lang = I18N.getLang();
    const wb = state.workerBundle;
    const cloudProv = state.cloudProvider || (wb && wb.provider) || 'cloudflare';
    const fr = state.frontingResults;
    const vg = state.vpngate;

    const extTab = state.extTab || 'free';
    const extHide = (panel) => (extTab === 'all' || extTab === panel ? '' : 'hidden');
    const extTabs = [
      ['free', lang === 'en' ? 'Free Configs & VPNGate' : 'کانفیگ رایگان و VPNGate', 'zap'],
      ['configless', lang === 'en' ? 'No-Config VPN (Aether / Firefox)' : 'VPN بدون کانفیگ (Aether / Firefox)', 'globe'],
      ['warp_tor', lang === 'en' ? 'WARP & Tor' : 'وارپ و تور', 'shield'],
      ['sidecars', lang === 'en' ? 'Psiphon, DNSTT & Relays' : 'سایفون، DNSTT و پل‌ها', 'globe'],
      ['security', lang === 'en' ? 'Security & Stealth' : 'امنیت و مخفی‌سازی', 'route'],
      ['share', lang === 'en' ? 'Share, P2P & Mobile' : 'اشتراک، P2P و موبایل', 'qr'],
      ['all', lang === 'en' ? 'Show All' : 'همه بخش‌ها', 'sliders'],
    ];

    root.innerHTML = `
      <div class="subtab-bar" role="tablist" aria-label="${esc(lang === 'en' ? 'Tools sections' : 'تب‌های ابزارها')}">
        ${extTabs.map(([id, label, ico]) => `<button type="button" role="tab" aria-selected="${extTab === id}" class="seg-pill-btn ${extTab === id ? 'is-active' : ''}" data-ext-tab="${id}">${ICONS[ico] || ''}<span>${esc(label)}</span></button>`).join('')}
      </div>
      <div class="quick-free-grid" data-ext-panel="free" ${extHide('free')}>
        <button type="button" class="quick-free-card is-accent" data-ext-jump="configless">
          <strong>${esc(lang === 'en' ? 'Aether & Firefox VPN' : 'Aether و Firefox VPN')}</strong>
          <small>${esc(lang === 'en' ? 'No subscription needed: MASQUE WARP or free Mozilla account with country list.' : 'بدون اشتراک: WARP روی MASQUE یا اکانت رایگان فایرفاکس با لیست کشورها.')}</small>
        </button>
        <button type="button" class="quick-free-card" data-ext-jump="warp_tor">
          <strong>${esc(lang === 'en' ? 'Cloudflare WARP & Tor' : 'WARP و شبکه Tor')}</strong>
          <small>${esc(lang === 'en' ? 'Auto-register free WARP, double-hop chain, or Tor with Snowflake bridges.' : 'ثبت‌نام خودکار WARP رایگان، زنجیره دولایه و Tor با پل Snowflake.')}</small>
        </button>
        <button type="button" class="quick-free-card" data-ext-jump="sidecars">
          <strong>${esc(lang === 'en' ? 'Psiphon & DNSTT' : 'سایفون و DNSTT')}</strong>
          <small>${esc(lang === 'en' ? 'Choose exit country on Psiphon or connect over DNS tunnel during blackouts.' : 'انتخاب کشور خروجی سایفون یا عبور اضطراری از تونل DNS.')}</small>
        </button>
        <button type="button" class="quick-free-card" id="ext-jump-worker">
          <strong>${esc(lang === 'en' ? 'Personal Cloud Worker' : 'ورکر شخصی مبهم‌شده')}</strong>
          <small>${esc(lang === 'en' ? 'Generate obfuscated Cloudflare/Deno/HF server with 0-RTT & fallback relay.' : 'ساخت سرور شخصی مبهم‌شده با 0-RTT و رله کمکی بدون خطای Abuse.')}</small>
        </button>
      </div>
      <div class="grid-2">
        <section class="card ed-span2" data-ext-panel="free" ${extHide('free')} style="grid-column:1 / -1;border-color:rgba(45,212,191,0.34)">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.zap} ${esc(t('ext.freeHubTitle'))}</h3>
            <span class="nav-badge">${fmtNum(S.freeFeedsCount || 3)} feeds</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.freeHubSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px">
            <button type="button" class="btn primary" id="ext-magic-free" ${state.busy.magicFree ? 'disabled' : ''}>
              ${ICONS.zap} ${esc(state.busy.magicFree ? t('dash.magicFreeWorking') : t('dash.magicFreeBtn'))}
            </button>
            <button type="button" class="btn ghost" id="free-harvest-btn" ${state.busy.freeHarvest ? 'disabled' : ''}>
              ${ICONS.refresh} ${esc(state.busy.freeHarvest ? t('ext.freeHarvestBusy') : t('ext.freeHarvestBtn'))}
            </button>
            <button type="button" class="btn ghost" id="ext-mahsang-btn" ${state.busy.mahsang ? 'disabled' : ''}>
              ${ICONS.globe} ${esc(state.busy.mahsang ? (lang === 'en' ? 'Scanning MahsaNG…' : 'در حال دریافت MahsaNG…') : (lang === 'en' ? 'Import MahsaNG Free Configs' : 'افزودن کانفیگ‌های رایگان MahsaNG'))}
            </button>
            <button type="button" class="btn ghost" id="free-proxy-btn" ${state.busy.freeProxy ? 'disabled' : ''}>
              ${ICONS.lan} ${esc(state.busy.freeProxy ? (lang === 'en' ? 'Scanning proxies…' : 'در حال اسکن پروکسی…') : (lang === 'en' ? 'Fetch Free SOCKS5/HTTP' : 'دریافت پروکسی رایگان SOCKS5/HTTP'))}
            </button>
            <button type="button" class="btn ghost" id="vpngate-fetch-btn" ${state.busy.vpngate ? 'disabled' : ''}>
              ${ICONS.globe} ${esc(state.busy.vpngate ? t('ext.vpngateBusy') : t('ext.vpngateFetch'))}
            </button>
            <button type="button" class="btn ghost" id="gfw-update-btn" ${state.busy.gfwUpdate ? 'disabled' : ''}>
              ${ICONS.shield} ${esc(state.busy.gfwUpdate ? (lang === 'en' ? 'Updating GFW...' : 'در حال آپدیت GFW...') : (lang === 'en' ? 'Auto Update GFW Rules' : 'آپدیت خودکار لیست GFW / ایران'))}
            </button>
            <button type="button" class="btn danger-ghost" id="gfw-reset-btn">
              ${ICONS.refresh} ${esc(lang === 'en' ? 'Reset GFW Rules' : 'ریست قوانین GFW')}
            </button>
            <button type="button" class="btn ghost" id="yt-preset-btn" ${state.busy.ytPreset ? 'disabled' : ''}>
              ${ICONS.zap} ${esc(lang === 'en' ? 'YouTube & Google Fast Preset' : 'کانفیگ بهینه یوتیوب و گوگل')}
            </button>
            <button type="button" class="btn primary small" id="yt-direct-dpi-btn" ${state.busy.ytPreset ? 'disabled' : ''}>
              ${ICONS.shield} ${esc(lang === 'en' ? 'Open YouTube (Direct Anti-DPI)' : 'یوتیوب مستقیم (ضد DPI)')}
            </button>
          </div>
          ${(() => {
            const gm = S.settings && S.settings.gfwRulesMeta;
            return gm ? `<div class="caption" style="margin-bottom:10px">${lang === 'en' ? `GFW rules updated: ${gm.okCount}/${gm.total} lists OK` : `آخرین آپدیت قوانین GFW/ایران: ${fmtNum(gm.okCount)} از ${fmtNum(gm.total)} لیست موفق`}</div>` : '';
          })()}
          <div class="catalog-grid" style="margin-bottom:12px">
            <div class="catalog-card">
              <strong>${esc(lang === 'en' ? 'Quick Free Sources Guide' : 'راهنمای سریع منابع رایگان داخلی')}</strong>
              <small class="caption">${esc(lang === 'en' ? 'This is a shortcut map to every built-in free access tool in Sayeban: public V2Ray/SOCKS5 scanners, VPNGate, Cloudflare Worker, WARP, Tor, and Psiphon.' : 'این کارت صرفاً راهنمای دسترسی سریع به ابزارهای رایگان داخلی سایه‌بان است (اسکنر V2Ray/SOCKS5، رله VPNGate، کلودفلیر ورکر، وارپ، تور و سایفون).')}</small>
              <div class="catalog-actions">
                <button type="button" class="btn ghost small" data-ext-jump="warp_tor">${esc(lang === 'en' ? 'WARP & Tor' : 'رفتن به وارپ/تور')}</button>
                <button type="button" class="btn ghost small" data-ext-jump="sidecars">${esc(lang === 'en' ? 'Psiphon & DNSTT' : 'رفتن به سایفون')}</button>
                <button type="button" class="btn ghost small" id="ext-jump-worker">${esc(lang === 'en' ? 'Cloud Worker ↓' : 'سرور ابری ↓')}</button>
              </div>
            </div>
            <div class="catalog-card">
              <strong>${esc(lang === 'en' ? 'NapsternetV (.npv / .npvt / .npvs)' : 'پشتیبانی از NapsternetV (.npv/.npvt/.npvs)')}</strong>
              <small class="caption">${esc(lang === 'en' ? 'Import open/Base64/Gzip configs or export encrypted Sayeban .npvs vaults.' : 'ورود فایل‌های باز و رمزنگاری‌شده سایه‌بان، تبدیل و خروجی استاندارد.')}</small>
              <button type="button" class="btn ghost small" id="ext-open-npv">${esc(lang === 'en' ? 'Open NPV Converter' : 'بازکردن ابزار NPV')}</button>
            </div>
            <div class="catalog-card">
              <strong>${esc(lang === 'en' ? 'Google / Gemini 403 Checker' : 'بررسی خطای 403 گوگل و جمینای')}</strong>
              <small class="caption">${esc(lang === 'en' ? 'Detects HTTP 403, geo-blocks & captchas on Google, Gemini, ChatGPT, Claude & YouTube.' : 'تشخیص دقیق خطای 403 داخلی، کپچا و محدودیت کشور روی گوگل، جمینای و سرویس‌های هوش مصنوعی.')}</small>
              <button type="button" class="btn ghost small" id="ext-check-google">${esc(lang === 'en' ? 'Run 403 Check' : 'اجرای تست 403')}</button>
            </div>
          </div>
          ${(() => {
            const fm = (S.settings && S.settings.freeHealthMonitor) || { enabled: false, intervalMinutes: 180, action: 'quarantine', lastSummary: null };
            const ls = fm.lastSummary;
            return `
              <div class="health-monitor-bar">
                <div style="min-width:200px">
                  <strong style="display:block;font-size:12px">${esc(lang === 'en' ? 'Auto Health Monitor (Free & VPNGate)' : 'پایش سلامت خودکار سرورهای رایگان و VPNGate')}</strong>
                  <small class="caption">${ls ? (lang === 'en' ? `Last check: ${ls.healthy} healthy · ${ls.dead} dead (${ls.action === 'delete' ? `${ls.removed} deleted` : `${ls.quarantined} quarantined`})` : `آخرین بررسی: ${fmtNum(ls.healthy)} سالم · ${fmtNum(ls.dead)} ناسالم (${ls.action === 'delete' ? `${fmtNum(ls.removed)} حذف` : `${fmtNum(ls.quarantined)} قرنطینه`})`) : (lang === 'en' ? 'Skips pinned & active servers automatically.' : 'سرورهای پین‌شده و سرور فعال فعلی را دست‌نخورده نگه می‌دارد.')}</small>
                </div>
                <div class="health-monitor-controls">
                  <label class="check-row" style="margin:0"><input type="checkbox" id="fm-enabled" ${fm.enabled ? 'checked' : ''}> <span>${esc(lang === 'en' ? 'Auto' : 'خودکار')}</span></label>
                  <select class="input select-chip" id="fm-interval" style="min-width:105px">
                    <option value="60" ${Number(fm.intervalMinutes) === 60 ? 'selected' : ''}>${lang === 'en' ? 'Every 1h' : 'هر ۱ ساعت'}</option>
                    <option value="180" ${Number(fm.intervalMinutes) === 180 || !fm.intervalMinutes ? 'selected' : ''}>${lang === 'en' ? 'Every 3h' : 'هر ۳ ساعت'}</option>
                    <option value="360" ${Number(fm.intervalMinutes) === 360 ? 'selected' : ''}>${lang === 'en' ? 'Every 6h' : 'هر ۶ ساعت'}</option>
                    <option value="720" ${Number(fm.intervalMinutes) === 720 ? 'selected' : ''}>${lang === 'en' ? 'Every 12h' : 'هر ۱۲ ساعت'}</option>
                  </select>
                  <select class="input select-chip" id="fm-action" style="min-width:110px">
                    <option value="quarantine" ${fm.action !== 'delete' ? 'selected' : ''}>${lang === 'en' ? 'Quarantine dead' : 'قرنطینه ناسالم'}</option>
                    <option value="delete" ${fm.action === 'delete' ? 'selected' : ''}>${lang === 'en' ? 'Delete dead' : 'حذف ناسالم'}</option>
                  </select>
                  <button type="button" class="btn ghost small" id="fm-save-btn">${esc(t('common.save'))}</button>
                  <button type="button" class="btn primary small" id="free-health-run" ${state.busy.freeHealth ? 'disabled' : ''}>${ICONS.refresh} ${esc(state.busy.freeHealth ? (lang === 'en' ? 'Checking…' : 'در حال پایش…') : (lang === 'en' ? 'Run Now' : 'اجرای پایش الان'))}</button>
                </div>
              </div>
            `;
          })()}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;padding-top:10px;border-top:1px solid var(--border-soft)">
            <input class="input ltr" id="ssconf-url-in" style="flex:1;min-width:220px" placeholder="${esc(t('ext.ssconfPlaceholder'))}">
            <button type="button" class="btn ghost small" id="ssconf-imp-btn">${ICONS.plus} ${esc(t('ext.ssconfBtn'))}</button>
          </div>
          ${state.harvestReport ? `
            <div class="harvest-diag">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <strong style="font-size:12px">${esc(lang === 'en' ? 'Free Server Scan Summary' : 'گزارش اسکن سرورهای رایگان')}:</strong>
                <span class="caption ltr">${fmtNum(state.harvestReport.okFeeds || 0)}/${fmtNum(state.harvestReport.totalFeeds || 0)} feeds · ${fmtNum(state.harvestReport.parsedTotal || 0)} parsed · ${fmtNum(state.harvestReport.probed || 0)} probed · ${fmtNum(state.harvestReport.reachable || 0)} reachable · +${fmtNum(state.harvestReport.added || 0)} added</span>
              </div>
              ${state.harvestReport.hint ? `<div class="caption" style="margin:0;color:var(--amber, #f59e0b)">${esc(state.harvestReport.hint)}</div>` : ''}
              <div class="harvest-feeds">
                ${(state.harvestReport.feedResults || []).map((f) => `
                  <span class="harvest-feed-pill ${f.ok ? 'is-ok' : 'is-fail'}" data-tip="${esc(f.ok ? `${f.source || ''} · ${f.parsed} parsed` : (f.error || 'failed'))}">
                    ${f.ok ? '✓' : '✕'} ${esc(lang === 'en' ? (f.nameEn || f.id) : (f.nameFa || f.id))} (${fmtNum(f.parsed || 0)})
                  </span>
                `).join('')}
              </div>
              ${(!state.harvestReport.added && (state.harvestReport.parsedTotal || 0) > 0) ? `
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
                  <button type="button" class="btn ghost small" id="free-harvest-unprobed" ${state.busy.freeHarvest || state.busy.freeProxy ? 'disabled' : ''}>
                    ${ICONS.plus} ${esc(lang === 'en' ? 'Import without TCP probe (test later)' : 'افزودن ۱۰ سرور بدون تست TCP (برای بررسی بعدی)')}
                  </button>
                </div>
              ` : ''}
            </div>
          ` : ''}
          ${Array.isArray(vg) && vg.length ? `
            <div style="margin-bottom:14px;padding:10px;border:1px solid var(--border-soft);border-radius:10px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
                <strong style="font-size:12px">${esc(t('ext.vpngateTitle'))}</strong>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <span class="nav-badge">${state.vpngateMeta && state.vpngateMeta.cached ? (lang === 'en' ? 'Cached list' : 'کش‌شده') : (lang === 'en' ? 'Live' : 'زنده')} · ${state.vpngateMeta && state.vpngateMeta.openvpnBinaryExists ? 'OpenVPN ✓' : (lang === 'en' ? 'Save .ovpn or install openvpn' : 'افزودن به لیست / دانلود .ovpn')}</span>
                  ${!(state.vpngateMeta && state.vpngateMeta.openvpnBinaryExists) && !(sidecars.openvpn && sidecars.openvpn.binaryExists) ? `
                    <button type="button" class="btn primary small" data-install-sidecar="openvpn" ${(state.busy.sidecarInstall || (S.installer && S.installer.running)) ? 'disabled' : ''}>
                      ${ICONS.refresh} ${esc(state.busy.sidecarInstall === 'openvpn' ? t('ext.installing') : (lang === 'en' ? 'Install OpenVPN' : 'دانلود OpenVPN داخلی'))}
                    </button>
                  ` : ''}
                </div>
              </div>
              ${state.vpngateMeta && state.vpngateMeta.warning ? `<div class="caption" style="margin:0 0 8px;color:var(--amber, #f59e0b)">${esc(state.vpngateMeta.warning)}</div>` : ''}
              <div class="vg-list">
                ${vg.slice(0, 10).map((r, idx) => `
                  <div class="vg-row">
                    <div class="vg-meta">
                      ${flagImg(String(r.countryShort || 'xx').toLowerCase(), 20)}
                      <div style="min-width:0">
                        <strong class="ltr">${esc(r.countryLong || r.countryShort)} · ${esc(r.ip)}:${esc(r.port)}</strong>
                        <small class="ltr">${esc(String(r.proto || 'tcp').toUpperCase())} · ${esc(r.speedMbps)} Mbps${r.tcpMs != null ? ` · ${r.tcpMs}ms` : ''}</small>
                      </div>
                    </div>
                    <div class="vg-actions">
                      <button type="button" class="btn primary small" data-imp-vg="${idx}" data-tip="${esc(lang === 'en' ? 'Import into server list (connect via OpenVPN)' : 'افزودن به لیست سرورهای برنامه (OpenVPN)')}">+ ${esc(lang === 'en' ? 'Add' : 'افزودن')}</button>
                      <button type="button" class="btn ghost small" data-dl-ovpn="${idx}" data-tip="${esc(lang === 'en' ? 'Download .ovpn profile file' : 'دانلود فایل .ovpn')}">⬇ .ovpn</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
          <div id="ext-worker-section" style="padding-top:12px;border-top:1px solid var(--border-soft)">
            ${(cloudProv === 'cloudflare' && window.SayebanCloudUI)
              ? window.SayebanCloudUI.renderCloudflarePanelHtml(wb && wb.brand === 'Sayeban Cloud Panel' ? wb : null, state.scpForm || {})
              : `
                <div class="ext-subtab-header">
                  <strong style="display:block;font-size:13px">${esc(t(cloudProv === 'deno' ? 'ext.workerTitleDeno' : cloudProv === 'huggingface' ? 'ext.workerTitleHf' : 'ext.workerTitle'))}</strong>
                </div>
                <p class="caption" style="margin:0 0 10px">${esc(t(cloudProv === 'deno' ? 'ext.workerSubDeno' : cloudProv === 'huggingface' ? 'ext.workerSubHf' : 'ext.workerSub'))}</p>
                <div class="ed-grid">
                  <label class="field">
                    <span>${esc(t('ext.cloudProvider'))}</span>
                    <select class="input" id="worker-provider">
                      <option value="cloudflare" ${cloudProv === 'cloudflare' ? 'selected' : ''}>${esc(t('cloudPanel.providerCf') !== 'cloudPanel.providerCf' ? t('cloudPanel.providerCf') : 'Sayeban Cloud Panel (Cloudflare)')}</option>
                      <option value="deno" ${cloudProv === 'deno' ? 'selected' : ''}>${esc(t('ext.cloudProviderDeno'))}</option>
                      <option value="huggingface" ${cloudProv === 'huggingface' ? 'selected' : ''}>${esc(t('ext.cloudProviderHf'))}</option>
                    </select>
                  </label>
                  <label class="field">
                    <span>${esc(t(cloudProv === 'deno' ? 'ext.workerHostDeno' : cloudProv === 'huggingface' ? 'ext.workerHostHf' : 'ext.workerHost'))}</span>
                    <input class="input ltr" id="worker-host-in" placeholder="${cloudProv === 'deno' ? 'my-sayeban.deno.dev' : cloudProv === 'huggingface' ? 'user-sayeban.hf.space' : 'edge.yourdomain.com'}" value="${esc((wb && wb.workerHost) || '')}">
                  </label>
                  <label class="field ed-span2">
                    <span>${esc(t('ext.workerCleanIp'))}</span>
                    <input class="input ltr" id="worker-clean-in" placeholder="104.16.132.229" value="${esc((wb && wb.cleanIp) || '')}">
                  </label>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
                  <button type="button" class="btn primary small" id="worker-gen-btn">${ICONS.plus} ${esc(t('ext.workerGenBtn'))}</button>
                  ${wb && wb.workerScript ? `<button type="button" class="btn ghost small" id="worker-copy-js">${ICONS.copy} ${esc(t('ext.workerCopyScript'))}</button>` : ''}
                  ${wb && wb.shareLink ? `<button type="button" class="btn ghost small" id="worker-copy-link">${ICONS.copy} VLESS Link</button>` : ''}
                </div>
                ${(() => {
                  const stepKey = cloudProv === 'deno' ? 'ext.denoGuideSteps' : cloudProv === 'huggingface' ? 'ext.hfGuideSteps' : 'ext.cfGuideSteps';
                  const guideTitleKey = cloudProv === 'deno' ? 'ext.denoGuideTitle' : cloudProv === 'huggingface' ? 'ext.hfGuideTitle' : 'ext.cfGuideTitle';
                  const stepsList = (wb && wb.provider === cloudProv && (lang === 'en' ? wb.stepsEn : wb.stepsFa)) || t(stepKey);
                  if (!Array.isArray(stepsList) || !stepsList.length) return '';
                  return `
                    <div style="margin-top:10px;padding:10px 12px;border:1px solid var(--border-soft);border-radius:10px;background:var(--card-inner-bg)">
                      <strong style="display:block;font-size:12px;margin-bottom:6px;color:var(--teal)">${esc(t(guideTitleKey))}</strong>
                      <div style="display:flex;flex-direction:column;gap:4px">
                        ${stepsList.map((line) => `<div class="caption" style="margin:0">${esc(line)}</div>`).join('')}
                      </div>
                    </div>
                  `;
                })()}
                ${wb && wb.workerScript ? `
                  <textarea class="input ltr" id="worker-js-out" rows="5" readonly style="margin-top:8px;font-size:11px">${esc(wb.workerScript)}</textarea>
                ` : ''}
              `}
          </div>
        </section>

        <div class="ed-span2" data-ext-panel="free" ${extHide('free')} style="grid-column:1 / -1">
          ${renderUnblockerCardHtml('ext')}
        </div>

        <section class="card" data-ext-panel="warp_tor" ${extHide('warp_tor')}>
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.shield} ${esc(t('ext.warpTitle'))}</h3>
            <span class="nav-badge">${esc((S.settings && S.settings.warpInWarp && S.settings.warpInWarp.enabled) ? t('ext.warpInWarpActive') : (warp.registered ? t('ext.warpRegistered') : t('ext.warpNotRegistered')))}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.warpSub'))}</p>
          <label class="check-row">
            <input type="checkbox" id="warp-enable" ${warp.enabled ? 'checked' : ''} ${!warp.registered ? 'disabled' : ''}>
            <span>${esc(t('ext.warpEnable'))}</span>
          </label>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('ext.warpEndpoint'))}</span>
              <input class="input ltr" id="warp-ep" value="${esc(warp.endpoint || 'engage.cloudflareclient.com')}">
            </label>
            <label class="field">
              <span>${esc(t('ext.warpPort'))}</span>
              <input class="input ltr" id="warp-port" type="number" value="${esc(warp.port || 2408)}">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('ext.warpLicense'))}</span>
              <input class="input ltr" id="warp-lic" value="${esc(warp.licenseKey || '')}" placeholder="xxxx-xxxx-xxxx">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('ext.warpChainOver'))}</span>
              <select class="input" id="warp-detour-node">
                <option value="">${esc(t('ext.warpChainNone'))}</option>
                ${(S.nodes || []).filter((n) => n.detourNodeId !== 'warp' && n.detourNodeId !== 'warp2').map((n) => `
                  <option value="${esc(n.id)}" ${warp.detourNodeId === n.id ? 'selected' : ''}>${esc(n.name)} (${esc(n.protocol)})</option>
                `).join('')}
              </select>
              <small class="caption">${esc(t('ext.warpChainHint'))}</small>
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            <button type="button" class="btn primary small" id="warp-reg-btn">${ICONS.plus} ${esc(t('ext.warpRegister'))}</button>
            <button type="button" class="btn ghost small" id="warp-in-warp-btn" ${state.busy.warpInWarp ? 'disabled' : ''}>${ICONS.shield} ${esc(state.busy.warpInWarp ? t('ext.warpInWarpBusy') : t('ext.warpInWarpBtn'))}</button>
            <button type="button" class="btn ghost small" id="warp-add-node" ${!warp.registered ? 'disabled' : ''}>${ICONS.server} ${esc(t('ext.warpAddNode'))}</button>
            <button type="button" class="btn ghost small" id="warp-scan-btn">${ICONS.zap} ${esc(t('ext.warpScan'))}</button>
            <button type="button" class="btn ghost small" id="warp-amnezia-btn" ${!warp.registered ? 'disabled' : ''}>${ICONS.shield} ${esc(t('ext.warpAmneziaBtn'))}</button>
          </div>
          ${state.amneziaConf ? `
            <div style="margin-top:10px">
              <textarea class="input ltr" id="warp-amnezia-out" rows="4" readonly style="font-size:11px">${esc(state.amneziaConf)}</textarea>
              <button type="button" class="btn ghost small" id="warp-amnezia-copy" style="margin-top:6px">${ICONS.copy} ${esc(t('common.copy'))}</button>
            </div>
          ` : ''}
          ${state.warpScan ? `
            <div class="dest-chips" style="margin-top:10px">
              ${state.warpScan.slice(0, 6).map((ep) => `
                <button type="button" class="dest-chip ltr" data-use-ep="${esc(ep.host)}" data-use-port="${esc(ep.port)}" style="cursor:pointer">
                  ${esc(ep.host)}:${esc(ep.port)} · ${ep.ok ? `${ep.ms}ms` : 'timeout'}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </section>

        <section class="card" data-ext-panel="warp_tor" ${extHide('warp_tor')}>
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.globe} ${esc(t('ext.torTitle'))}</h3>
            <span class="nav-badge">${esc(tor.status || 'stopped')} ${tor.bootstrapPct ? `${tor.bootstrapPct}%` : ''}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.torSub'))}</p>
          ${!tor.binaryExists ? `
            <div class="hero-error" style="margin-bottom:10px">
              <div>${esc(t('ext.torMissingBin'))}</div>
              <button type="button" class="btn primary small" id="tor-install-btn" style="margin-top:8px" ${(S.installer && S.installer.running) ? 'disabled' : ''}>
                ${ICONS.refresh} ${esc((S.installer && S.installer.running && S.installer.kind === 'install-tor') ? (S.installer.message || '...') : t('ext.torInstall'))}
              </button>
              ${(S.installer && S.installer.error && S.installer.kind === 'install-tor') ? `<div style="margin-top:6px">${esc(S.installer.error)}</div>` : ''}
            </div>` : ''}
          ${tor.bootstrapPct > 0 && tor.bootstrapPct < 100 ? `<div class="sub-progress"><div class="sub-progress-fill" style="width:${tor.bootstrapPct}%"></div></div>` : ''}
          <div style="margin-bottom:8px">
            <span class="caption" style="display:block;margin-bottom:6px">${esc(t('ext.torPresetsLabel'))}</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px">
              ${torPresets.map((p) => `<button type="button" class="btn ghost small" data-tor-preset="${esc(p.id)}">${ICONS.shield} ${esc(lang === 'en' ? (p.nameEn || p.id) : (p.nameFa || p.id))}</button>`).join('')}
            </div>
          </div>
          <label class="check-row">
            <input type="checkbox" id="tor-use-bridges" ${torSet.useBridges ? 'checked' : ''}>
            <span>${esc(t('ext.torBridgesEnable'))}</span>
          </label>
          <label class="field">
            <span>${esc(t('ext.torExitCountries'))}</span>
            <input class="input ltr" id="tor-exits" value="${esc(torSet.exitCountries || '')}" placeholder="de,nl,ch">
          </label>
          <label class="field">
            <span>${esc(t('ext.torBridges'))}</span>
            <textarea class="input ltr" id="tor-bridges" rows="3" placeholder="obfs4 ...">${esc(torSet.bridges || '')}</textarea>
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            ${tor.status === 'running' || tor.status === 'bootstrapping'
              ? `<button type="button" class="btn danger-ghost small" id="tor-stop-btn">${esc(t('ext.torStop'))}</button>
                 <button type="button" class="btn ghost small" id="tor-newnym-btn">${ICONS.refresh} ${esc(t('ext.torNewNym'))}</button>`
              : `<button type="button" class="btn primary small" id="tor-start-btn" ${!tor.binaryExists ? 'disabled' : ''}>${ICONS.power} ${esc(t('ext.torStart'))}</button>`
            }
            ${tor.socksPort ? `<span class="ping-badge ltr">SOCKS5 127.0.0.1:${esc(tor.socksPort)}</span>` : ''}
          </div>
        </section>

        <section class="card" data-ext-panel="sidecars" ${extHide('sidecars')}>
          ${(() => {
            const inst = S.installer || {};
            const installBtn = (kind, label = t('ext.installBinary')) => {
              const isBusy = state.busy.sidecarInstall === kind || (inst.running && inst.kind === `install-${kind}`);
              const anyBusy = Boolean(state.busy.sidecarInstall || inst.running);
              return `<button type="button" class="btn primary small" data-install-sidecar="${kind}" ${anyBusy ? 'disabled' : ''}>${ICONS.refresh} ${esc(isBusy ? (inst.message || t('ext.installing')) : label)}</button>`;
            };
            return `
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.route} ${esc(t('ext.sidecarsTitle'))}</h3>
            <span class="nav-badge ltr">P:${esc(psSt.status || 'stopped')} · D:${esc(dnSt.status || 'stopped')} · I:${esc(i2St.status || 'stopped')}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.sidecarsSub'))}</p>
          ${inst.error && String(inst.kind || '').startsWith('install-') && inst.kind !== 'install-engine' && inst.kind !== 'install-tor'
            ? `<div class="hero-error" style="margin-bottom:10px">${esc(inst.error)}</div>` : ''}
          <div style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <div class="ed-grid">
              <div class="field" style="min-width:0">
                <span>${esc(t('ext.psiphonRegion'))}</span>
                <button type="button" class="btn ghost psi-country-trigger" id="psi-country-btn" data-tip="${esc(lang === 'en' ? 'Open country selector & auto-recommend fastest region' : 'باز کردن لیست کشورها با پرچم، تست همه و پیشنهاد بهترین کشور')}">
                  <span class="psi-country-main">
                    ${psSet.region ? flagImg(String(psSet.region).toLowerCase(), 18) : ICONS.globe}
                    <span>${esc(psSet.region ? String(psSet.region).toUpperCase() : (lang === 'en' ? 'Auto (Best Country)' : 'خودکار (انتخاب هوشمند)'))}</span>
                  </span>
                  <span class="caption psi-country-cta">${esc(lang === 'en' ? 'Choose / Test' : 'انتخاب / تست همه')}</span>
                </button>
              </div>
              <div class="field" style="justify-content:flex-end">
                <div style="display:flex;flex-wrap:wrap;gap:6px">
                  ${psSt.status === 'running'
                    ? `<button type="button" class="btn danger-ghost small" id="psi-stop">${esc(t('ext.psiphonStop'))} (:${esc(psSt.socksPort)})</button>`
                    : `<button type="button" class="btn primary small" id="psi-start" ${!psSt.binaryExists ? 'disabled' : ''}>${ICONS.power} ${esc(t('ext.psiphonStart'))}</button>`
                  }
                  ${!psSt.binaryExists ? installBtn('psiphon', `${t('ext.installBinary')} (Psiphon)`) : ''}
                </div>
              </div>
            </div>
          </div>
          <div class="ed-grid" style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <label class="field">
              <span>${esc(t('ext.dnsttResolver'))}</span>
              <input class="input ltr" id="dnstt-res" value="${esc(dnSet.resolver || '1.1.1.1:53')}">
            </label>
            <label class="field">
              <span>${esc(t('ext.dnsttDomain'))}</span>
              <input class="input ltr" id="dnstt-dom" value="${esc(dnSet.domain || '')}" placeholder="t.example.com">
            </label>
            <label class="field ed-span2">
              <span>${esc(t('ext.dnsttPubkey'))}</span>
              <input class="input ltr" id="dnstt-key" value="${esc(dnSet.pubkey || '')}" placeholder="hex-pubkey">
            </label>
            <div class="ed-span2" style="display:flex;flex-wrap:wrap;gap:8px">
              ${dnSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="dnstt-stop">${esc(t('ext.dnsttStop'))} (:${esc(dnSt.socksPort)})</button>`
                : `<button type="button" class="btn primary small" id="dnstt-start" ${!dnSt.binaryExists ? 'disabled' : ''}>${ICONS.power} ${esc(t('ext.dnsttStart'))}</button>`
              }
              ${!dnSt.binaryExists ? installBtn('dnstt', `${t('ext.installBinary')} (DNSTT)`) : ''}
              ${i2St.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="i2p-stop">${esc(t('ext.i2pStop'))} (:${esc(i2St.socksPort)})</button>`
                : `<button type="button" class="btn ghost small" id="i2p-start" ${!i2St.binaryExists ? 'disabled' : ''}>${ICONS.globe} ${esc(t('ext.i2pStart'))}</button>`
              }
              ${!i2St.binaryExists ? installBtn('i2p', `${t('ext.installBinary')} (I2P)`) : ''}
            </div>
          </div>
          <div class="ed-grid" style="padding-bottom:10px;border-bottom:1px solid var(--border-soft);margin-bottom:10px">
            <label class="field">
              <span>${esc(t('ext.icmpServer'))}</span>
              <input class="input ltr" id="icmp-srv" value="${esc(icSet.server || '')}" placeholder="ping.example.com">
            </label>
            <label class="field">
              <span>${esc(t('ext.icmpPass'))}</span>
              <input class="input ltr" id="icmp-pass" type="password" value="${esc(icSet.password || '')}">
            </label>
            <div class="ed-span2" style="display:flex;flex-wrap:wrap;gap:8px">
              ${icSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="icmp-stop">${esc(t('ext.icmpStop'))} (:${esc(icSt.socksPort)})</button>`
                : `<button type="button" class="btn ghost small" id="icmp-start" ${!icSt.binaryExists ? 'disabled' : ''}>${ICONS.zap} ${esc(t('ext.icmpStart'))}</button>`
              }
              ${!icSt.binaryExists ? installBtn('icmp', `${t('ext.installBinary')} (ICMP)`) : ''}
            </div>
          </div>
          <div>
            <strong style="display:block;font-size:12px;margin-bottom:6px">${esc(t('ext.relayTitle'))}</strong>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
              ${rlSt.status === 'running'
                ? `<button type="button" class="btn danger-ghost small" id="relay-stop">${esc(t('ext.relayStop'))}</button>
                   ${rlSt.publicUrl ? `<button type="button" class="btn ghost small ltr" id="relay-copy-url">${ICONS.copy} ${esc(rlSt.publicUrl)}</button>` : ''}`
                : `<button type="button" class="btn ghost small" id="relay-cf-btn" ${!rlSt.cloudflaredExists ? 'disabled' : ''}>${ICONS.plus} ${esc(t('ext.relayStartCf'))}</button>
                   ${!rlSt.cloudflaredExists ? installBtn('cloudflared', `${t('ext.installBinary')} (Cloudflared)`) : ''}
                   <button type="button" class="btn ghost small" id="relay-bore-btn">${ICONS.plus} ${esc(t('ext.relayStartBore'))}</button>`
              }
            </div>
          </div>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border-soft);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="caption" style="margin:0"><strong>OpenVPN (VPNGate):</strong> ${sidecars.openvpn && sidecars.openvpn.binaryExists ? (lang === 'en' ? 'Installed & ready' : 'نصب و آماده اتصال مستقیم') : (lang === 'en' ? 'Binary not installed' : 'نصب نشده')}</span>
            ${!(sidecars.openvpn && sidecars.openvpn.binaryExists) ? installBtn('openvpn', `${t('ext.installBinary')} (OpenVPN)`) : `<span class="badge-ok">OpenVPN ✓</span>`}
          </div>
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="sidecars" ${extHide('sidecars')}>
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.globe} ${esc(t('ext.frontingTitle'))}</h3>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.frontingSub'))}</p>
          <div class="ed-grid">
            <label class="field">
              <span>Target Host (WS)</span>
              <input class="input ltr" id="front-target" placeholder="your-domain.com">
            </label>
            <label class="field">
              <span>Node</span>
              <select class="input" id="front-node">
                <option value="">—</option>
                ${(S.nodes || []).map((n) => `<option value="${esc(n.id)}" ${S.selected === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}
              </select>
            </label>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">
            <button type="button" class="btn primary small" id="front-scan-btn" ${state.busy.fronting ? 'disabled' : ''}>${ICONS.zap} ${esc(t('ext.frontingScan'))}</button>
            <button type="button" class="btn ghost small" id="front-apply-btn" ${state.busy.fronting ? 'disabled' : ''}>${ICONS.shield} ${esc(t('ext.frontingApplyNode'))}</button>
          </div>
          ${Array.isArray(fr) && fr.length ? `
            <div class="dest-chips" style="margin-top:10px">
              ${fr.slice(0, 5).map((r) => `<span class="dest-chip ltr">${esc(r.provider)}: ${esc(r.frontSni)} · ${r.ok ? `${r.ms}ms` : 'fail'}</span>`).join('')}
            </div>
          ` : ''}
        </section>

        <section class="card ed-span2" data-ext-panel="security" ${extHide('security')} style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.shield} ${esc(t('ext.lockTitle'))}</h3>
            <span class="nav-badge">${esc(lock.enabled ? t('active') : t('inactive'))}</span>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.lockSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <input type="password" class="input ltr" id="lock-new-pin" style="max-width:220px" placeholder="PIN (4-16)">
            <button type="button" class="btn primary small" id="lock-set-btn">${esc(t('ext.lockEnable'))}</button>
            ${lock.enabled ? `<button type="button" class="btn danger-ghost small" id="lock-disable-btn">${esc(t('ext.lockDisable'))}</button>` : ''}
            <label class="check-row" style="margin:0">
              <input type="checkbox" id="lock-mask-chk" ${lock.maskSensitive ? 'checked' : ''}>
              <span>${esc(t('ext.lockMask'))}</span>
            </label>
          </div>
        </section>

        <section class="card" data-ext-panel="security" ${extHide('security')}>
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.qr} ${esc(t('ext.stegoTitle'))}</h3>
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.stegoSub'))}</p>
          <label class="field">
            <span>${esc(t('ext.stegoPassword'))}</span>
            <input type="password" class="input ltr" id="stego-pass" placeholder="••••••">
          </label>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <button type="button" class="btn primary small" id="stego-enc-png">${esc(t('ext.stegoEncodePng'))}</button>
            <button type="button" class="btn ghost small" id="stego-enc-json">${esc(t('ext.stegoEncodeJson'))}</button>
            <button type="button" class="btn ghost small" id="stego-enc-text">${esc(t('ext.stegoEncodeText'))}</button>
          </div>
          ${state.stegoOutput ? (
            state.stegoOutput.format === 'png'
              ? `<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;padding:10px;border:1px solid var(--border-soft);border-radius:10px">
                   <img src="${esc(state.stegoOutput.dataUrl)}" alt="Stego PNG" width="64" height="64" style="border-radius:8px;border:1px solid var(--border)">
                   <a class="btn primary small" href="${esc(state.stegoOutput.dataUrl)}" download="${esc(state.stegoOutput.filename || 'sayeban-stealth.png')}">${esc(t('ext.stegoDownloadPng'))}</a>
                 </div>`
              : `<div style="margin-bottom:12px">
                   <textarea class="input ltr" id="stego-out-text" rows="4" readonly>${esc(state.stegoOutput.content || '')}</textarea>
                   <button type="button" class="btn ghost small" id="stego-copy-out" style="margin-top:6px">${ICONS.copy} ${esc(t('common.copy'))}</button>
                 </div>`
          ) : ''}
          <div style="padding-top:10px;border-top:1px solid var(--border-soft)">
            <textarea class="input" id="stego-in-text" rows="3" placeholder="${esc(t('ext.stegoInputPlaceholder'))}" style="margin-bottom:8px"></textarea>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
              <label class="btn ghost small" style="cursor:pointer">
                ${ICONS.plus} ${esc(t('ext.stegoUploadPng'))}
                <input type="file" id="stego-file" accept="image/png" hidden>
              </label>
              <button type="button" class="btn primary small" id="stego-dec-btn">${esc(t('ext.stegoDecodeBtn'))}</button>
            </div>
          </div>
        </section>

        <section class="card" data-ext-panel="share" ${extHide('share')}>
          ${(() => {
            if (!state.guestInfo) {
              state.guestInfo = { loading: true, guests: S.guestUsers || [], guestPort: ((S.settings && S.settings.localPort) || 2080) + 1, ips: [] };
              api('GET', '/api/lan/guest').then((r) => {
                state.guestInfo = r;
                if (state.view === 'extensions') renderExtensions();
              }).catch(() => {});
            }
            const gInfo = state.guestInfo || {};
            const guests = Array.isArray(S.guestUsers) ? S.guestUsers : (gInfo.guests || []);
            const lanIp = (gInfo.ips && gInfo.ips[0] && gInfo.ips[0].ip) || '127.0.0.1';
            const gPort = gInfo.guestPort || (((S.settings && S.settings.localPort) || 2080) + 1);
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.lan} ${esc(t('ext.guestTitle'))}</h3>
                <span class="nav-badge ltr">:${fmtNum(gPort)}</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.guestSub'))}</p>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
                <input class="input" id="guest-label" style="flex:1;min-width:150px" placeholder="${esc(t('ext.guestLabel'))}">
                <input class="input ltr" id="guest-ttl" type="number" min="5" max="1440" value="60" style="width:95px" title="${esc(t('ext.guestTtl'))}">
                <button type="button" class="btn primary small" id="guest-create">${ICONS.plus} ${esc(t('ext.guestCreate'))}</button>
              </div>
              ${!guests.length ? `<div class="caption">${esc(t('ext.guestEmpty'))}</div>` : `
                <div class="node-list">
                  ${guests.map((g) => {
                    const remMin = Math.max(1, Math.ceil(((g.expiresAt || Date.now()) - Date.now()) / 60000));
                    const url = `http://${g.username}:${g.password}@${lanIp}:${gPort}`;
                    return `
                      <div class="node-row" style="padding:8px 11px">
                        <div style="min-width:0">
                          <strong>${esc(g.label)}</strong>
                          <div class="caption ltr">${esc(g.username)}:${esc(g.password)} · ${fmtNum(remMin)}m</div>
                        </div>
                        <div style="display:flex;gap:6px;align-items:center">
                          <button type="button" class="icon-btn" data-guest-copy="${esc(url)}" title="${esc(t('common.copy'))}">${ICONS.copy}</button>
                          <button type="button" class="icon-btn is-danger" data-guest-del="${esc(g.id)}">${ICONS.trash}</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="security" ${extHide('security')}>
          ${(() => {
            const chaffCfg = (S.settings && S.settings.chaff) || {};
            const chaffSt = S.chaff || {};
            const active = Boolean(chaffSt.running || chaffCfg.enabled);
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.zap} ${esc(t('ext.chaffTitle'))}</h3>
                <span class="nav-badge">${esc(active ? t('active') : t('inactive'))}</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.chaffSub'))}</p>
              <label class="check-row">
                <input type="checkbox" id="chaff-enable" ${active ? 'checked' : ''}>
                <span>${esc(t('ext.chaffEnable'))}</span>
              </label>
              <label class="check-row">
                <input type="checkbox" id="chaff-human-burst" ${chaffCfg.humanBurst || chaffSt.humanBurst ? 'checked' : ''}>
                <span>${esc(t('ext.chaffHumanBurst'))}</span>
              </label>
              <div class="ed-grid">
                <label class="field">
                  <span>${esc(t('ext.chaffIntensity'))}</span>
                  <select class="input" id="chaff-intensity">
                    <option value="low" ${(chaffCfg.intensity || 'low') === 'low' ? 'selected' : ''}>${esc(t('ext.chaffLow'))}</option>
                    <option value="medium" ${chaffCfg.intensity === 'medium' ? 'selected' : ''}>${esc(t('ext.chaffMedium'))}</option>
                    <option value="high" ${chaffCfg.intensity === 'high' ? 'selected' : ''}>${esc(t('ext.chaffHigh'))}</option>
                  </select>
                </label>
                <label class="field">
                  <span>${esc(t('ext.chaffSchedLabel'))}</span>
                  <select class="input" id="chaff-sched">
                    ${(() => {
                      const sched = (S.settings && S.settings.trafficShaping && S.settings.trafficShaping.stealthSchedule) || 'off';
                      return `
                        <option value="off" ${sched === 'off' ? 'selected' : ''}>${esc(t('ext.chaffSchedOff'))}</option>
                        <option value="night_strict" ${sched === 'night_strict' ? 'selected' : ''}>${esc(t('ext.chaffSchedNight'))}</option>
                        <option value="always_adaptive" ${sched === 'always_adaptive' ? 'selected' : ''}>${esc(t('ext.chaffSchedAdaptive'))}</option>
                      `;
                    })()}
                  </select>
                </label>
                <div class="field ed-span2">
                  <span>${esc(t('ext.chaffStats'))}</span>
                  <div class="ping-badge ltr" style="margin-top:4px">${fmtNum(chaffSt.packetsSent || 0)} pkts · ${esc(formatBytes(chaffSt.bytesGenerated || 0))}</div>
                </div>
              </div>
              <label class="field">
                <span>${esc(t('ext.chaffTargets'))}</span>
                <textarea class="input ltr" id="chaff-targets" rows="2">${esc((chaffCfg.targets || ['www.aparat.com', 'www.digikala.com', 'www.cloudflare.com']).join('\n'))}</textarea>
              </label>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn primary small" id="chaff-save-btn">${esc(t('common.apply'))}</button>
                <button type="button" class="btn ghost small" id="chaff-burst-btn">${ICONS.zap} ${esc(t('ext.chaffBurst'))}</button>
              </div>
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="share" ${extHide('share')}>
          ${(() => {
            const p2pList = S.p2pSessions || [];
            const offer = state.p2pOffer;
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.shield} ${esc(t('ext.p2pTitle'))}</h3>
                <span class="nav-badge ltr">${fmtNum(p2pList.length)} active</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.p2pSub'))}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
                <input class="input" id="p2p-label" style="flex:1;min-width:140px" placeholder="Sayeban Peer">
                <button type="button" class="btn primary small" id="p2p-create-btn">${ICONS.plus} ${esc(t('ext.p2pCreate'))}</button>
              </div>
              ${offer ? `
                <div style="padding:10px;border:1px solid var(--border-soft);border-radius:10px;margin-bottom:10px">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
                    <strong style="font-size:12px">PIN: <span class="ltr" style="color:var(--teal)">${esc(offer.pin)}</span></strong>
                    <button type="button" class="btn ghost small" id="p2p-copy-offer">${ICONS.copy} ${esc(t('common.copy'))}</button>
                  </div>
                  <textarea class="input ltr" id="p2p-out-token" rows="2" readonly>${esc(offer.offerToken)}</textarea>
                </div>
              ` : ''}
              ${p2pList.length ? `
                <div class="node-list" style="margin-bottom:10px">
                  ${p2pList.map((ps) => `
                    <div class="node-row" style="padding:7px 11px">
                      <span class="caption ltr">${esc(ps.label)} · PIN:${esc(ps.pin)} · ${fmtNum(ps.count)} nodes</span>
                      <button type="button" class="icon-btn is-danger" data-p2p-del="${esc(ps.id)}">${ICONS.trash}</button>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="caption" style="margin-bottom:10px">${esc(t('ext.p2pEmpty'))}</div>`}
              <div style="padding-top:10px;border-top:1px solid var(--border-soft)">
                <strong style="display:block;font-size:12px;margin-bottom:6px">${esc(t('ext.p2pAcceptTitle'))}</strong>
                <textarea class="input ltr" id="p2p-in-token" rows="2" placeholder="${esc(t('ext.p2pOfferToken'))}" style="margin-bottom:6px"></textarea>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <input class="input ltr" id="p2p-in-pin" style="width:140px" placeholder="${esc(t('ext.p2pPin'))}">
                  <button type="button" class="btn primary small" id="p2p-accept-btn">${esc(t('ext.p2pAcceptBtn'))}</button>
                </div>
              </div>
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="security" ${extHide('security')}>
          ${(() => {
            const ap = (S.settings && S.settings.autopilot) || { enabled: false, level: 0, lastStageName: 'normal' };
            const stages = S.autopilotStages || [
              { level: 0, id: 'normal', nameFa: 'عادی (پویا)', nameEn: 'Normal (Auto)' },
              { level: 1, id: 'fragment_deep', nameFa: 'Fragment عمیق + Record', nameEn: 'Deep Fragment + Record' },
              { level: 2, id: 'warp_rescue', nameFa: 'نجات با WARP / Warp-in-Warp', nameEn: 'WARP Rescue' },
              { level: 3, id: 'tor_snowflake', nameFa: 'شبکه Tor با پل Snowflake', nameEn: 'Tor Snowflake' },
              { level: 4, id: 'emergency_sidecar', nameFa: 'حالت اضطراری', nameEn: 'Emergency Survival' },
            ];
            const curLvl = Number(ap.level) || 0;
            const curStage = stages.find((x) => x.level === curLvl) || stages[0];
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.zap} ${esc(t('ext.autopilotTitle'))}</h3>
                <span class="nav-badge">${esc(t('ext.autopilotLevelLabel'))} ${fmtNum(curLvl)}/4 · ${esc(lang === 'en' ? curStage.nameEn : curStage.nameFa)}</span>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.autopilotSub'))}</p>
              <label class="check-row">
                <input type="checkbox" id="ap-enable" ${ap.enabled ? 'checked' : ''}>
                <span>${esc(t('ext.autopilotEnable'))}</span>
              </label>
              <div class="dest-chips" style="margin-bottom:10px">
                ${stages.map((st) => `
                  <span class="dest-chip" style="${st.level === curLvl ? 'border-color:var(--teal);color:var(--teal);font-weight:700' : ''}">
                    ${fmtNum(st.level)} · ${esc(lang === 'en' ? st.nameEn : st.nameFa)}
                  </span>
                `).join('')}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px">
                <button type="button" class="btn primary small" id="ap-step-btn" ${curLvl >= 4 || state.busy.autopilot ? 'disabled' : ''}>${ICONS.zap} ${esc(t('ext.autopilotStep'))}</button>
                <button type="button" class="btn ghost small" id="ap-reset-btn" ${curLvl === 0 || state.busy.autopilot ? 'disabled' : ''}>${ICONS.refresh} ${esc(t('ext.autopilotReset'))}</button>
              </div>
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="share" ${extHide('share')}>
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.qr} ${esc(t('ext.friendPackTitle'))}</h3>
            ${state.friendPack ? `<span class="nav-badge">${fmtNum(state.friendPack.linksCount || 0)} paths</span>` : ''}
          </div>
          <p class="caption" style="margin-top:0">${esc(t('ext.friendPackSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <button type="button" class="btn primary small" id="fp-create-btn" ${state.busy.friendPack ? 'disabled' : ''}>${ICONS.plus} ${esc(t('ext.friendPackBtn'))}</button>
            ${state.friendPack ? `<button type="button" class="btn ghost small" id="fp-qr-btn">${ICONS.qr} ${esc(t('ext.friendPackQr'))}</button>` : ''}
            ${state.friendPack ? `<button type="button" class="btn ghost small" id="fp-copy-btn">${ICONS.copy} ${esc(t('common.copy'))}</button>` : ''}
          </div>
          ${state.friendPack ? `
            <textarea class="input ltr" id="fp-out-text" rows="3" readonly style="margin-bottom:10px;font-size:11px">${esc(state.friendPack.shareText || state.friendPack.inviteToken || '')}</textarea>
          ` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:10px;border-top:1px solid var(--border-soft)">
            <button type="button" class="btn ghost small" id="drop-html-btn" ${state.busy.offlineDrop ? 'disabled' : ''}>⬇ ${esc(t('ext.offlineHtmlBtn'))}</button>
            <button type="button" class="btn ghost small" id="drop-wav-btn" ${state.busy.offlineDrop ? 'disabled' : ''}>🔊 ${esc(t('ext.offlineWavBtn'))}</button>
            <label class="btn ghost small" style="cursor:pointer">
              ${ICONS.plus} ${esc(t('ext.offlineImportBtn'))}
              <input type="file" id="drop-import-file" accept=".html,.htm,.txt,.wav,.json" hidden>
            </label>
          </div>
        </section>

        <section class="card" data-ext-panel="share" ${extHide('share')}>
          ${(() => {
            const tg = (S.settings && S.settings.telegramDeadDrop) || {};
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.rss} ${esc(t('ext.tgDropTitle'))}</h3>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('ext.tgDropSub'))}</p>
              <div class="ed-grid">
                <label class="field ed-span2">
                  <span>${esc(t('ext.tgBotToken'))}</span>
                  <input type="password" class="input ltr" id="tg-token" value="" placeholder="${tg.hasBotToken ? (I18N.getLang() === 'en' ? '•••••••• (saved — leave blank to keep)' : '•••••••• (ذخیره شده — برای حفظ خالی بگذارید)') : '123456:ABC-DEF...'}">
                </label>
                <label class="field ed-span2">
                  <span>${esc(t('ext.tgChatId'))}</span>
                  <input class="input ltr" id="tg-chat" value="${esc(tg.chatId || '')}" placeholder="-1001234567890">
                </label>
              </div>
              <button type="button" class="btn primary small" id="tg-fetch-btn" ${state.busy.telegramDrop ? 'disabled' : ''}>
                ${ICONS.refresh} ${esc(t('ext.tgFetchBtn'))}
              </button>
            `;
          })()}
        </section>

        <section class="card" data-ext-panel="share" ${extHide('share')}>
          ${(() => {
            if (!state.mobileBundle) {
              state.mobileBundle = { loading: true };
              api('GET', '/api/mobile/bundle').then((r) => {
                state.mobileBundle = r;
                if (state.view === 'extensions') renderExtensions();
              }).catch(() => { state.mobileBundle = { error: true }; });
            }
            const mb = state.mobileBundle || {};
            const qrSvg = mb.portalUrl && window.SayebanQR ? window.SayebanQR.renderSvg(mb.portalUrl, 130) : '';
            return `
              <div class="card-head-row">
                <h3 class="card-title">${ICONS.qr} ${esc(t('mob.hubTitle'))}</h3>
              </div>
              <p class="caption" style="margin-top:0">${esc(t('mob.hubSub'))}</p>
              ${mb.portalUrl ? `
                <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
                  ${qrSvg ? `<div class="qr-box" style="padding:8px;background:#fff;border-radius:10px">${qrSvg}</div>` : ''}
                  <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:6px">
                    <div class="caption ltr">${esc(mb.portalUrl)}</div>
                    <div class="caption">${esc(t('mob.wifiProxy'))}: <bdi class="ltr">${esc(mb.proxyAddress || '—')}</bdi></div>
                    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">
                      <a href="/mobile" target="_blank" rel="noopener noreferrer" class="btn primary small">${esc(t('mob.openPortal'))}</a>
                      <button type="button" class="btn ghost small" id="mob-copy-sub">${ICONS.copy} ${esc(t('mob.copySub'))}</button>
                      <button type="button" class="btn ghost small" id="mob-dl-sb">${ICONS.plus} ${esc(t('mob.dlSingbox'))}</button>
                    </div>
                  </div>
                </div>
                ${(() => {
                  const dl = mb.appDeepLinks || mb.deepLinks;
                  return dl ? `
                  <div class="dest-chips">
                    <button type="button" class="dest-chip ltr" data-mob-copy="${esc(dl.v2rayng || '')}" style="cursor:pointer">v2rayNG Link</button>
                    <button type="button" class="dest-chip ltr" data-mob-copy="${esc(dl.hiddify || '')}" style="cursor:pointer">Hiddify Link</button>
                    <button type="button" class="dest-chip ltr" data-mob-copy="${esc(dl.singbox || '')}" style="cursor:pointer">sing-box Link</button>
                  </div>
                ` : '';
                })()}
              ` : `<div class="caption">${esc(t('common.loading'))}</div>`}
            `;
          })()}
        </section>
        <div id="ext-configless-host" data-ext-panel="configless" ${extHide('configless')} style="grid-column:1 / -1"></div>
      </div>
    `;

    const cfglessHost = $('#ext-configless-host', root);
    const jumpFromConfigless = (targetView, targetExtTab, targetSel) => {
      if (targetView === 'extensions' && targetExtTab) {
        setExtTab(targetExtTab);
      } else if (targetView) {
        if (targetExtTab) state.extTab = targetExtTab;
        switchView(targetView);
      }
      if (targetSel) {
        setTimeout(() => {
          const el = document.querySelector(targetSel);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const card = el.closest('.card') || el;
            card.classList.add('search-highlight');
            setTimeout(() => card.classList.remove('search-highlight'), 2400);
          }
        }, 90);
      }
    };
    const mountConfigless = () => {
      if (!cfglessHost || !window.SayebanConfiglessUI) return;
      cfglessHost.dataset.loaded = '1';
      window.SayebanConfiglessUI.renderConfiglessPanel(cfglessHost, {
        toast,
        onNodesChanged: async () => { await refreshStateQuiet(); },
        onNavigate: jumpFromConfigless,
        onOpenWireGuardModal: () => {
          if (window.SayebanV33UI && typeof window.SayebanV33UI.openWireGuardModal === 'function') {
            window.SayebanV33UI.openWireGuardModal({
              nodes: (state.S && state.S.nodes) || [],
              toast,
              copyText,
              onChanged: (st) => { if (st) state.S = st; renderActiveView(); },
            });
          } else {
            switchView('configs');
          }
        },
      });
    };
    if (cfglessHost && (extTab === 'configless' || extTab === 'all')) {
      mountConfigless();
    }
    const setExtTab = (tabId) => {
      state.extTab = tabId || 'free';
      $$('[data-ext-tab]', root).forEach((btn) => {
        const active = btn.dataset.extTab === state.extTab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      $$('[data-ext-panel]', root).forEach((el) => {
        el.hidden = state.extTab !== 'all' && el.dataset.extPanel !== state.extTab;
      });
      renderNav();
      if ((state.extTab === 'configless' || state.extTab === 'all') && cfglessHost && !cfglessHost.dataset.loaded) {
        mountConfigless();
      }
    };
    $$('[data-ext-tab]', root).forEach((btn) => btn.addEventListener('click', () => setExtTab(btn.dataset.extTab)));
    $$('[data-ext-jump]', root).forEach((btn) => btn.addEventListener('click', () => setExtTab(btn.dataset.extJump)));
    $('#ext-jump-worker', root)?.addEventListener('click', () => {
      setExtTab('free');
      const el = $('#ext-worker-section', root);
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('search-highlight'); setTimeout(() => el.classList.remove('search-highlight'), 2400); }
    });

    bindUnblockerCard(root, 'ext', renderExtensions);

    $('#warp-enable', root)?.addEventListener('change', async (e) => {
      await api('POST', '/api/settings', {
        settings: {
          warp: {
            enabled: e.target.checked,
            endpoint: $('#warp-ep', root).value.trim(),
            port: Number($('#warp-port', root).value || 2408),
            licenseKey: $('#warp-lic', root).value.trim(),
            detourNodeId: $('#warp-detour-node', root)?.value || '',
          },
        },
      });
      renderExtensions();
    });
    $('#warp-detour-node', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/settings', {
          settings: { warp: { detourNodeId: e.target.value || '' } },
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-reg-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/warp/register', {
          licenseKey: $('#warp-lic', root).value.trim(),
          endpoint: $('#warp-ep', root).value.trim(),
          port: Number($('#warp-port', root).value || 2408),
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-add-node', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/warp/add-node', {});
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-in-warp-btn', root)?.addEventListener('click', async () => {
      state.busy.warpInWarp = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/warp/in-warp', {
          licenseKey: $('#warp-lic', root)?.value.trim() || '',
        });
        toast(`${t('ext.warpInWarpActive')} (${res.outerEndpoint} → ${res.innerEndpoint})`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.warpInWarp = false; renderExtensions(); }
    });
    $('#warp-scan-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/warp/scan', {});
        state.warpScan = res.endpoints || [];
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-amnezia-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/warp/amnezia-conf', {
          endpoint: $('#warp-ep', root)?.value.trim(),
          port: Number($('#warp-port', root)?.value || 500),
        });
        state.amneziaConf = res.configText || '';
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#warp-amnezia-copy', root)?.addEventListener('click', () => copyText($('#warp-amnezia-out', root)?.value || ''));
    $$('[data-use-ep]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('POST', '/api/settings', {
          settings: { warp: { endpoint: b.dataset.useEp, port: Number(b.dataset.usePort || 2408) } },
        });
        renderExtensions();
      });
    });

    $('#ext-magic-free', root)?.addEventListener('click', async () => {
      state.busy.magicFree = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/quick-connect', { connect: true });
        toast((res.steps && res.steps[0]) || t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.magicFree = false; renderExtensions(); }
    });
    const runFreeHarvest = async (allowUnprobedFallback = false) => {
      state.busy.freeHarvest = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/harvest', { limit: 10, allowUnprobedFallback });
        state.harvestReport = res;
        state.lastHarvestKind = 'v2ray';
        toast(res.added ? `${fmtNum(res.added)} ${t('subs.configsCount')}` : (res.hint || `0 ${t('subs.configsCount')}`), res.added ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.freeHarvest = false; renderExtensions(); }
    };
    const runProxyHarvest = async (allowUnprobedFallback = false) => {
      state.busy.freeProxy = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/harvest-proxies', { type: 'all', limit: 10, allowUnprobedFallback });
        state.harvestReport = res;
        state.lastHarvestKind = 'proxy';
        toast(res.added ? `${fmtNum(res.added)} SOCKS5/HTTP` : (res.hint || `0 SOCKS5/HTTP`), res.added ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.freeProxy = false; renderExtensions(); }
    };
    $('#free-harvest-btn', root)?.addEventListener('click', () => runFreeHarvest(false));
    $('#ext-mahsang-btn', root)?.addEventListener('click', () => runMahsaNgImport(false, () => renderExtensions()));
    $('#free-proxy-btn', root)?.addEventListener('click', () => runProxyHarvest(false));
    $('#ext-open-npv', root)?.addEventListener('click', openNpvModal);
    $('#ext-check-google', root)?.addEventListener('click', () => runGoogleAiCheck(''));
    $('#gfw-update-btn', root)?.addEventListener('click', async () => {
      state.busy.gfwUpdate = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/gfw/update', {});
        if (res.state) state.S = res.state;
        const okC = (res.meta && res.meta.okCount) || 0;
        const tot = (res.meta && res.meta.total) || 3;
        toast(lang === 'en' ? `GFW lists updated (${okC}/${tot})` : `لیست‌های GFW/ایران به‌روز شد (${fmtNum(okC)} از ${fmtNum(tot)})`, okC > 0 ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.gfwUpdate = false; renderExtensions(); }
    });
    $('#gfw-reset-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/settings/reset', { scope: 'gfw' });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? 'GFW rules cleared (servers preserved)' : 'قوانین GFW پاک‌سازی شد؛ کانفیگ‌های شما حفظ شدند.', 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#yt-preset-btn', root)?.addEventListener('click', async () => {
      state.busy.ytPreset = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/youtube-preset', {});
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? 'YouTube & Google Fast Preset applied (conflicts cleared)' : 'پروفایل یوتیوب و گوگل اعمال شد و تداخل قوانین قبلی پاک شد.', 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.ytPreset = false; renderExtensions(); }
    });
    $('#yt-direct-dpi-btn', root)?.addEventListener('click', async () => {
      state.busy.ytPreset = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/youtube-preset', { startDirectUnblocker: true, setSystemProxy: false });
        if (res.state) state.S = res.state;
        toast(res.unblockerStarted
          ? (lang === 'en' ? 'Direct Anti-DPI proxy started on port 2089 for YouTube/Google' : 'بازکننده مستقیم ضد DPI روی پورت 2089 برای یوتیوب و گوگل فعال شد.')
          : (lang === 'en' ? 'Preset applied; start DPI Unblocker card manually if port is busy' : 'پروفایل اعمال شد (پورت ضد DPI را از کارت زیر بررسی کنید).'),
        res.unblockerStarted ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.ytPreset = false; renderExtensions(); }
    });
    $('#free-harvest-unprobed', root)?.addEventListener('click', () => {
      if (state.lastHarvestKind === 'proxy') runProxyHarvest(true);
      else runFreeHarvest(true);
    });
    $('#fm-save-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            freeHealthMonitor: {
              enabled: Boolean($('#fm-enabled', root)?.checked),
              intervalMinutes: Number($('#fm-interval', root)?.value || 180),
              action: $('#fm-action', root)?.value === 'delete' ? 'delete' : 'quarantine',
            },
          },
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#free-health-run', root)?.addEventListener('click', async () => {
      state.busy.freeHealth = true;
      renderExtensions();
      try {
        const action = $('#fm-action', root)?.value === 'delete' ? 'delete' : 'quarantine';
        const res = await api('POST', '/api/free/health-sweep', { action });
        if (res.state) state.S = res.state;
        toast(lang === 'en'
          ? `Checked ${res.checked}: ${res.healthy} healthy, ${res.dead} dead`
          : `بررسی ${fmtNum(res.checked)} سرور: ${fmtNum(res.healthy)} سالم، ${fmtNum(res.dead)} ناسالم`,
        'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.freeHealth = false; renderExtensions(); }
    });
    $('#vpngate-fetch-btn', root)?.addEventListener('click', async () => {
      state.busy.vpngate = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/vpngate', { limit: 12 });
        state.vpngate = res.relays || [];
        state.vpngateMeta = {
          cached: Boolean(res.cached),
          cachedAt: res.cachedAt || null,
          warning: res.warning || null,
          openvpnBinaryExists: Boolean(res.openvpnBinaryExists),
        };
        toast(res.warning || `${fmtNum(state.vpngate.length)} VPNGate`, res.warning ? 'info' : 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.vpngate = false; renderExtensions(); }
    });
    $$('[data-imp-vg]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        const item = state.vpngate && state.vpngate[Number(b.dataset.impVg)];
        if (!item) return;
        try {
          const res = await api('POST', '/api/free/vpngate/import', {
            ip: item.ip,
            port: item.port,
            countryShort: item.countryShort,
            countryLong: item.countryLong,
            tcpMs: item.tcpMs,
            ovpnConfig: item.ovpnConfig,
          });
          if (res.state) state.S = res.state;
          toast(res.openvpnBinaryExists
            ? (lang === 'en' ? 'VPNGate server added — ready to connect!' : 'سرور VPNGate به لیست اضافه شد و آماده اتصال است.')
            : (lang === 'en' ? 'Added to list. Install openvpn binary to connect inside Sayeban, or use .ovpn download.' : 'سرور به لیست اضافه شد. برای اتصال مستقیم داخل برنامه، باینری openvpn را نصب کنید یا فایل .ovpn را باز کنید.'),
          'ok');
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-dl-ovpn]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const item = state.vpngate && state.vpngate[Number(b.dataset.dlOvpn)];
        if (!item || !item.ovpnConfig) return;
        const blob = new Blob([item.ovpnConfig], { type: 'application/x-openvpn-profile' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `vpngate-${item.countryShort}-${item.ip}.ovpn`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        toast(t('common.success'), 'ok');
      });
    });
    $('#ssconf-imp-btn', root)?.addEventListener('click', async () => {
      const url = ($('#ssconf-url-in', root)?.value || '').trim();
      if (!url) return;
      try {
        await api('POST', '/api/free/ssconf', { url });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    if (cloudProv === 'cloudflare' && window.SayebanCloudUI && $('#ext-worker-section', root)) {
      window.SayebanCloudUI.bindEvents($('#ext-worker-section', root), {
        api,
        toast,
        getScannedCleanIps: () => {
          const pool = Array.isArray(state.cdnScan) ? state.cdnScan : [];
          return pool.map((e) => (typeof e === 'string' ? e : (e.ip || e.host || ''))).filter(Boolean);
        },
        onProviderChange: (prov) => {
          state.cloudProvider = prov;
          renderExtensions();
        },
        onBundle: (res, form) => {
          state.workerBundle = res;
          state.scpForm = {
            workerName: form.workerName,
            workerHost: form.workerHost,
            themeId: form.themeId,
            cleanIps: (form.cleanIps || []).join(', '),
            proxyIp: form.proxyIp,
            proxyIps: (form.proxyIps || []).join(', '),
            utlsFp: form.utlsFp,
            alpn: form.alpn,
            egressLabel: form.egressLabel,
            fragment: form.fragment,
            ports: form.ports,
            enableVless: form.enableVless,
            enableTrojan: form.enableTrojan,
            enableCoverPage: form.enableCoverPage,
            fragmentHint: form.fragmentHint,
            enableKv: form.enableKv,
            importNode: form.importNode,
          };
          if (res.state) state.S = res.state;
          renderExtensions();
        },
      });
    } else {
      $('#worker-provider', root)?.addEventListener('change', (e) => {
        state.cloudProvider = e.target.value;
        renderExtensions();
      });
      $('#worker-gen-btn', root)?.addEventListener('click', async () => {
        const provider = $('#worker-provider', root)?.value || state.cloudProvider || 'cloudflare';
        const workerHost = ($('#worker-host-in', root)?.value || '').trim();
        const cleanIp = ($('#worker-clean-in', root)?.value || '').trim();
        const relayHost = ($('#worker-relay-in', root)?.value || '').trim();
        try {
          const res = await api('POST', '/api/free/worker-bundle', {
            provider,
            workerHost,
            cleanIp,
            relayHost,
            importNode: Boolean(workerHost),
          });
          state.workerBundle = res;
          state.cloudProvider = provider;
          toast(res.importedNode ? t('common.success') : t('ext.workerCopyScript'), 'ok');
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
      $('#worker-copy-js', root)?.addEventListener('click', () => copyText($('#worker-js-out', root)?.value || ''));
      $('#worker-copy-link', root)?.addEventListener('click', () => copyText((state.workerBundle && state.workerBundle.shareLink) || ''));
    }

    $$('[data-tor-preset]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/tor/apply-preset', { presetId: b.dataset.torPreset, start: Boolean(tor.binaryExists) });
          toast(t('common.success'), 'ok');
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });

    $$('[data-install-sidecar]', root).forEach((b) => {
      b.addEventListener('click', () => installSidecarBinary(b.dataset.installSidecar));
    });

    $('#psi-country-btn', root)?.addEventListener('click', openPsiphonCountryModal);
    $('#psi-start', root)?.addEventListener('click', async () => {
      try {
        const curRegion = (state.S.settings && state.S.settings.psiphon && state.S.settings.psiphon.region) || '';
        await api('POST', '/api/sidecars/psiphon/start', { region: curRegion });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#psi-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/psiphon/stop', {});
      renderExtensions();
    });
    $('#dnstt-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/dnstt/start', {
          resolver: $('#dnstt-res', root)?.value.trim() || '1.1.1.1:53',
          domain: $('#dnstt-dom', root)?.value.trim() || '',
          pubkey: $('#dnstt-key', root)?.value.trim() || '',
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#dnstt-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/dnstt/stop', {});
      renderExtensions();
    });
    $('#i2p-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/i2p/start', {});
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#i2p-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/i2p/stop', {});
      renderExtensions();
    });
    $('#icmp-start', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/icmp/start', {
          server: $('#icmp-srv', root)?.value.trim() || '',
          password: $('#icmp-pass', root)?.value || '',
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#icmp-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/icmp/stop', {});
      renderExtensions();
    });
    $('#relay-cf-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/relay/start', { method: 'cloudflared' });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#relay-bore-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/sidecars/relay/start', { method: 'bore' });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#relay-stop', root)?.addEventListener('click', async () => {
      await api('POST', '/api/sidecars/relay/stop', {});
      renderExtensions();
    });
    $('#relay-copy-url', root)?.addEventListener('click', (e) => {
      const txt = e.currentTarget.textContent.trim();
      copyText(txt);
    });

    $('#front-scan-btn', root)?.addEventListener('click', async () => {
      state.busy.fronting = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/tools/fronting-probe', { targetHost: $('#front-target', root)?.value.trim() || '' });
        state.frontingResults = res.results || [];
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.fronting = false; renderExtensions(); }
    });
    $('#front-apply-btn', root)?.addEventListener('click', async () => {
      const nodeId = $('#front-node', root)?.value || '';
      if (!nodeId) return;
      state.busy.fronting = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/tools/fronting-probe', {
          targetHost: $('#front-target', root)?.value.trim() || '',
          applyNodeId: nodeId,
        });
        state.frontingResults = res.results || [];
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.fronting = false; renderExtensions(); }
    });

    $('#tor-install-btn', root)?.addEventListener('click', () => runInstall('install-tor'));
    $('#tor-start-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/tor/start', {
          useBridges: $('#tor-use-bridges', root).checked,
          bridges: $('#tor-bridges', root).value,
          exitCountries: $('#tor-exits', root).value,
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#tor-stop-btn', root)?.addEventListener('click', async () => {
      await api('POST', '/api/tor/stop', {});
      renderExtensions();
    });
    $('#tor-newnym-btn', root)?.addEventListener('click', async () => {
      try { await api('POST', '/api/tor/newnym', {}); toast(t('common.success'), 'ok'); } catch (err) { toast(err.message, 'err'); }
    });

    $('#lock-set-btn', root)?.addEventListener('click', async () => {
      const pin = ($('#lock-new-pin', root).value || '').trim();
      try {
        await api('POST', '/api/lock/set', { pin, maskSensitive: $('#lock-mask-chk', root).checked });
        state.unlocked = true;
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#lock-disable-btn', root)?.addEventListener('click', async () => {
      const pin = ($('#lock-new-pin', root).value || '').trim();
      try {
        await api('POST', '/api/lock/disable', { pin });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#lock-mask-chk', root)?.addEventListener('change', async (e) => {
      await api('POST', '/api/lock/mask', { maskSensitive: e.target.checked });
    });

    const runStegoEncode = async (format) => {
      try {
        const password = ($('#stego-pass', root)?.value || '');
        const res = await api('POST', '/api/stego/encode', { format, password });
        state.stegoOutput = res;
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    };
    $('#stego-enc-png', root)?.addEventListener('click', () => runStegoEncode('png'));
    $('#stego-enc-json', root)?.addEventListener('click', () => runStegoEncode('json'));
    $('#stego-enc-text', root)?.addEventListener('click', () => runStegoEncode('text'));
    $('#stego-copy-out', root)?.addEventListener('click', () => copyText($('#stego-out-text', root)?.value || ''));
    $('#stego-dec-btn', root)?.addEventListener('click', async () => {
      const content = ($('#stego-in-text', root)?.value || '').trim();
      if (!content) return;
      try {
        const res = await api('POST', '/api/stego/decode', {
          content,
          password: $('#stego-pass', root)?.value || '',
          import: true,
        });
        toast(`${fmtNum(res.added || res.nodesFound || 0)} ${t('subs.configsCount')}`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#stego-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) {
          bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        }
        const pngBase64 = btoa(bin);
        const res = await api('POST', '/api/stego/decode', {
          pngBase64,
          password: $('#stego-pass', root)?.value || '',
          import: true,
        });
        toast(`${fmtNum(res.added || res.nodesFound || 0)} ${t('subs.configsCount')}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });

    $('#guest-create', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/lan/guest', {
          label: ($('#guest-label', root)?.value || '').trim(),
          ttlMinutes: Number($('#guest-ttl', root)?.value || 60),
        });
        state.guestInfo = { guests: (state.S && state.S.guestUsers) || [res.guest], guestPort: res.guestPort, ips: res.ips };
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-guest-copy]', root).forEach((b) => b.addEventListener('click', () => copyText(b.dataset.guestCopy)));
    $$('[data-guest-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/lan/guest/${b.dataset.guestDel}`);
          state.guestInfo = null;
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });

    $('#chaff-save-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/chaff/toggle', {
          enabled: $('#chaff-enable', root)?.checked,
          humanBurst: $('#chaff-human-burst', root)?.checked,
          intensity: $('#chaff-intensity', root)?.value || 'low',
          targets: ($('#chaff-targets', root)?.value || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
        });
        await api('POST', '/api/settings', {
          settings: {
            trafficShaping: { stealthSchedule: $('#chaff-sched', root)?.value || 'off' },
          },
        });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#chaff-burst-btn', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/chaff/burst', {});
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });

    $('#p2p-create-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/p2p/offer', {
          label: ($('#p2p-label', root)?.value || '').trim() || 'Sayeban Peer',
        });
        state.p2pOffer = res;
        toast(`PIN: ${res.pin}`, 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#p2p-copy-offer', root)?.addEventListener('click', () => copyText($('#p2p-out-token', root)?.value || ''));
    $$('[data-p2p-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('DELETE', `/api/p2p/sessions/${b.dataset.p2pDel}`);
          renderExtensions();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#p2p-accept-btn', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/p2p/accept', {
          offerToken: ($('#p2p-in-token', root)?.value || '').trim(),
          pin: ($('#p2p-in-pin', root)?.value || '').trim(),
        });
        toast(`${fmtNum(res.added || res.found || 0)} ${t('subs.configsCount')}`, 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });

    $('#ap-enable', root)?.addEventListener('change', async (e) => {
      try {
        await api('POST', '/api/autopilot/toggle', { enabled: e.target.checked });
        toast(t('common.success'), 'ok');
        renderExtensions();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#ap-step-btn', root)?.addEventListener('click', async () => {
      state.busy.autopilot = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/autopilot/step', {});
        toast(`${t('ext.autopilotLevelLabel')} ${fmtNum(res.level)}: ${lang === 'en' ? res.stage.nameEn : res.stage.nameFa}`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.autopilot = false; renderExtensions(); }
    });
    $('#ap-reset-btn', root)?.addEventListener('click', async () => {
      state.busy.autopilot = true;
      renderExtensions();
      try {
        await api('POST', '/api/autopilot/reset', {});
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.autopilot = false; renderExtensions(); }
    });

    $('#fp-create-btn', root)?.addEventListener('click', async () => {
      state.busy.friendPack = true;
      renderExtensions();
      try {
        state.friendPack = await api('POST', '/api/free/friend-pack', {});
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.friendPack = false; renderExtensions(); }
    });
    $('#fp-copy-btn', root)?.addEventListener('click', () => copyText((state.friendPack && (state.friendPack.shareText || state.friendPack.inviteToken)) || ''));
    $('#fp-qr-btn', root)?.addEventListener('click', () => {
      if (!state.friendPack) return;
      openQrModal({ name: t('ext.friendPackTitle'), raw: state.friendPack.qrPayload || state.friendPack.inviteToken });
    });

    const downloadBlob = (blob, filename) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    };
    $('#drop-html-btn', root)?.addEventListener('click', async () => {
      state.busy.offlineDrop = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/offline-drop', {});
        state.offlineDrop = res;
        downloadBlob(new Blob([res.htmlContent], { type: 'text/html;charset=utf-8' }), res.filenameHtml || 'sayeban-emergency.html');
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.offlineDrop = false; renderExtensions(); }
    });
    $('#drop-wav-btn', root)?.addEventListener('click', async () => {
      state.busy.offlineDrop = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/free/offline-drop', {});
        state.offlineDrop = res;
        const bin = atob(res.wavBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        downloadBlob(new Blob([bytes], { type: 'audio/wav' }), res.filenameWav || 'sayeban-audio-drop.wav');
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
      finally { state.busy.offlineDrop = false; renderExtensions(); }
    });
    $('#drop-import-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        let res;
        if (/\.wav$/i.test(file.name) || file.type === 'audio/wav') {
          const buf = new Uint8Array(await file.arrayBuffer());
          let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          }
          res = await api('POST', '/api/free/offline-drop/import', { wavBase64: btoa(bin) });
        } else {
          const content = await file.text();
          res = await api('POST', '/api/free/offline-drop/import', { content });
        }
        toast(`${fmtNum(res.added || res.found || 0)} ${t('subs.configsCount')}`, 'ok');
        renderExtensions();
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });

    $('#tg-fetch-btn', root)?.addEventListener('click', async () => {
      const botToken = ($('#tg-token', root)?.value || '').trim();
      const chatId = ($('#tg-chat', root)?.value || '').trim();
      state.busy.telegramDrop = true;
      renderExtensions();
      try {
        const res = await api('POST', '/api/dead-drop/telegram', { botToken, chatId, import: true });
        toast(`${fmtNum(res.added || res.found || 0)} ${t('subs.configsCount')}`, 'ok');
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        state.busy.telegramDrop = false;
        renderExtensions();
      }
    });

    $('#mob-copy-sub', root)?.addEventListener('click', () => {
      if (state.mobileBundle && state.mobileBundle.subUrl) copyText(state.mobileBundle.subUrl);
    });
    $('#mob-dl-sb', root)?.addEventListener('click', async () => {
      try {
        const res = await api('GET', '/api/mobile/singbox-profile');
        downloadBlob(new Blob([JSON.stringify(res, null, 2)], { type: 'application/json;charset=utf-8' }), 'sayeban-mobile-singbox.json');
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-mob-copy]', root).forEach((b) => {
      b.addEventListener('click', () => { if (b.dataset.mobCopy) copyText(b.dataset.mobCopy); });
    });
  }

  /* ----------------------------- Settings View ----------------------------- */
  function renderSettings() {
    const root = $('#settings-root');
    if (!root || !state.S) return;
    if (!state.advisor) refreshAdvisor();
    if (!state.elevatedStatus) {
      api('GET', '/api/system/elevated-task').then((r) => {
        state.elevatedStatus = r;
        if (state.view === 'settings') renderSettings();
      }).catch(() => {});
    }
    const elev = state.elevatedStatus;
    const S = state.S.settings || {};
    const eng = state.S.engine || {};
    const coreType = ['xray', 'mihomo', 'hysteria', 'gost'].includes(S.coreType) ? S.coreType : 'sing-box';
    const curTheme = normalizeThemePrefs(getSavedThemePrefs() || S.theme);
    const presets = (state.advisor && state.advisor.presets) || [];
    const profiles = state.S.profiles || [];
    const lang = I18N.getLang();
    const setTab = state.settingsTab || 'themes';
    const setHide = (panel) => (setTab === 'all' || setTab === panel ? '' : 'hidden');
    const autoRotVal = (() => { try { return localStorage.getItem('sayeban_theme_autorotate') || 'off'; } catch { return 'off'; } })();
    const setTabs = [
      ['themes', lang === 'en' ? 'Themes & Look' : 'تم و ظاهر', 'sliders'],
      ['core', lang === 'en' ? 'Core & Network' : 'هسته و شبکه', 'server'],
      ['advanced', lang === 'en' ? 'Anti-DPI & Advanced' : 'ضدسانسور و پیشرفته', 'shield'],
      ['presets', lang === 'en' ? 'Presets & Automation' : 'پروفایل و اتوماسیون', 'zap'],
      ['backup', lang === 'en' ? 'Backup, Usage & Reset' : 'پشتیبان، مصرف و ریست', 'refresh'],
      ['all', lang === 'en' ? 'Show All' : 'همه بخش‌ها', 'globe'],
    ];
    root.innerHTML = `
      <div class="subtab-bar" role="tablist" aria-label="${esc(lang === 'en' ? 'Settings sections' : 'تب‌های تنظیمات')}">
        ${setTabs.map(([id, label, ico]) => `<button type="button" role="tab" aria-selected="${setTab === id}" class="seg-pill-btn ${setTab === id ? 'is-active' : ''}" data-set-tab="${id}">${ICONS[ico] || ''}<span>${esc(label)}</span></button>`).join('')}
      </div>
      <div class="grid-2">
        <section class="card ed-span2" data-set-panel="themes" ${setHide('themes')} style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.sliders} ${esc(t('settings.themeTitle'))}</h3>
            <button type="button" class="btn ghost small" id="set-theme-reset">${esc(t('settings.themeReset'))}</button>
          </div>
          ${window.SayebanV35UI ? `
            <div class="field" style="margin-bottom:14px">
              <span><strong>${esc(lang === 'en' ? 'Layout Skins (Full Menu & Structure — AIMP Style)' : 'پوسته‌های ساختاری کامل (تغییر کل منوبندی و ظاهر — سبک AIMP)')}</strong></span>
              <div id="set-skin-grid-wrap">${window.SayebanV35UI.renderSkinSelectorHtml(curTheme.skin || 'classic', lang === 'en')}</div>
            </div>
          ` : ''}
          <label class="field">
            <span>${esc(t('settings.themePreset'))}</span>
            <div class="theme-card-grid">
              ${THEME_PRESETS.map((pr) => `
                <button type="button" class="theme-card ${curTheme.preset === pr.id ? 'is-active' : ''}" data-theme-preset="${esc(pr.id)}">
                  <div class="theme-card-preview" style="background:${esc(pr.bg)}">
                    <div class="tcp-side" style="background:${esc(pr.side)}"></div>
                    <div class="tcp-main">
                      <div class="tcp-bar" style="background:${esc(pr.accent)}"></div>
                      <div class="tcp-cards">
                        <div class="tcp-box" style="background:${esc(pr.card)}"></div>
                        <div class="tcp-box" style="background:${esc(pr.card)}"></div>
                      </div>
                    </div>
                  </div>
                  <div class="theme-card-meta">
                    <strong>${esc(themeLabel(pr))}</strong>
                    <small>${esc(lang === 'en' ? pr.tagEn : pr.tagFa)}</small>
                  </div>
                </button>
              `).join('')}
            </div>
          </label>
          <div class="random-theme-bar">
            <div>
              <strong style="font-size:12.5px;display:block">${esc(lang === 'en' ? 'Random & Auto Theme Generator' : 'ساخت تم رندوم و چرخش خودکار')}</strong>
              <small class="caption">${esc(lang === 'en' ? 'Generate a harmonious theme palette with one click or rotate automatically.' : 'با یک کلیک یک تم هماهنگ و خوانا بسازید یا چرخش خودکار تم را فعال کنید.')}</small>
            </div>
            <div class="random-theme-controls">
              <select class="input select-chip" id="theme-rand-mood" style="min-width:110px">
                <option value="all">${esc(lang === 'en' ? 'Any mood' : 'همه سبک‌ها')}</option>
                <option value="dark">${esc(lang === 'en' ? 'Dark only' : 'فقط تیره')}</option>
                <option value="light">${esc(lang === 'en' ? 'Light only' : 'فقط روشن')}</option>
              </select>
              <button type="button" class="btn primary small" id="theme-rand-btn">${ICONS.zap} ${esc(lang === 'en' ? 'Random Theme' : 'تم رندوم بساز')}</button>
              <select class="input select-chip" id="theme-autorotate-sel" style="min-width:140px" aria-label="${esc(lang === 'en' ? 'Auto rotate theme' : 'چرخش خودکار تم')}">
                <option value="off" ${autoRotVal === 'off' ? 'selected' : ''}>${esc(lang === 'en' ? 'Auto-rotate: Off' : 'چرخش خودکار: خاموش')}</option>
                <option value="launch" ${autoRotVal === 'launch' ? 'selected' : ''}>${esc(lang === 'en' ? 'On every launch' : 'هر بار باز شدن برنامه')}</option>
                <option value="1" ${autoRotVal === '1' ? 'selected' : ''}>${esc(lang === 'en' ? 'Every 1 min' : 'هر ۱ دقیقه')}</option>
                <option value="5" ${autoRotVal === '5' ? 'selected' : ''}>${esc(lang === 'en' ? 'Every 5 min' : 'هر ۵ دقیقه')}</option>
                <option value="30" ${autoRotVal === '30' ? 'selected' : ''}>${esc(lang === 'en' ? 'Every 30 min' : 'هر ۳۰ دقیقه')}</option>
                <option value="60" ${autoRotVal === '60' ? 'selected' : ''}>${esc(lang === 'en' ? 'Every 1 hour' : 'هر ۱ ساعت')}</option>
              </select>
            </div>
          </div>
          <div style="margin-top:14px;padding:12px;border-radius:var(--radius-sm);border:1px solid var(--border-soft);background:var(--card-deep-bg)">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              <strong style="font-size:12.5px">${esc(lang === 'en' ? 'Custom Theme Creator & Import/Export' : 'سازنده تم سفارشی و ورود/خروجی JSON')}</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <input class="input" id="theme-custom-name" style="width:170px;padding:5px 8px" placeholder="${esc(lang === 'en' ? 'Theme name...' : 'نام تم جدید...')}">
                <button type="button" class="btn primary small" id="theme-custom-save">${esc(lang === 'en' ? 'Save Current' : 'ذخیره تم فعلی')}</button>
                <button type="button" class="btn ghost small" id="theme-custom-export">${esc(lang === 'en' ? 'Export JSON' : 'خروجی JSON')}</button>
                <label class="btn ghost small" style="cursor:pointer">${esc(lang === 'en' ? 'Import JSON' : 'ورود JSON')}<input type="file" id="theme-custom-import" accept=".json" hidden></label>
              </div>
            </div>
            ${((S.customThemes || []).length) ? (S.customThemes || []).map((ct) => `
              <div class="custom-theme-row">
                <div style="display:flex;align-items:center;gap:8px">
                  <span style="width:16px;height:16px;border-radius:999px;background:${esc(ct.accent)};border:1px solid var(--border)"></span>
                  <strong>${esc(ct.name)}</strong>
                  <small class="caption ltr">${esc(ct.basePreset)} · ${esc(ct.surface)} · ${esc(ct.sidebar)}</small>
                </div>
                <div style="display:flex;gap:6px">
                  <button type="button" class="btn ghost small" data-ct-apply="${esc(ct.id)}">${esc(lang === 'en' ? 'Apply' : 'اعمال')}</button>
                  <button type="button" class="btn ghost small" data-ct-del="${esc(ct.id)}">${esc(lang === 'en' ? 'Delete' : 'حذف')}</button>
                </div>
              </div>
            `).join('') : `<small class="caption">${esc(lang === 'en' ? 'Customize accent, surface, sidebar, and density above, then save it as your own theme.' : 'ظاهر، رنگ، بافت، سایدبار و تراکم دلخواه را بالا تنظیم کنید و به‌عنوان تم اختصاصی ذخیره نمایید.')}</small>`}
          </div>
          <div class="grid-3" style="margin-top:12px">
            <label class="field">
              <span>${esc(t('settings.themeAccent'))}</span>
              <div style="display:flex;align-items:center;gap:8px">
                <input type="color" id="set-theme-accent" value="${esc(curTheme.accent)}" style="width:42px;height:34px;padding:2px;border-radius:8px;border:1px solid var(--border);background:var(--input-bg);cursor:pointer">
                <span class="caption ltr">${esc(curTheme.accent)}</span>
              </div>
            </label>
            <div class="field">
              <span>${esc(t('settings.themeRadius'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.radius === 'sharp' ? 'is-active' : ''}" data-theme-radius="sharp">${esc(t('settings.radiusSharp'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.radius === 'balanced' ? 'is-active' : ''}" data-theme-radius="balanced">${esc(t('settings.radiusBalanced'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.radius === 'soft' ? 'is-active' : ''}" data-theme-radius="soft">${esc(t('settings.radiusSoft'))}</button>
              </div>
            </div>
            <div class="field">
              <span>${esc(t('settings.themeFontScale'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.fontScale === 'compact' ? 'is-active' : ''}" data-theme-scale="compact">${esc(t('settings.scaleCompact'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.fontScale === 'normal' ? 'is-active' : ''}" data-theme-scale="normal">${esc(t('settings.scaleNormal'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.fontScale === 'comfortable' ? 'is-active' : ''}" data-theme-scale="comfortable">${esc(t('settings.scaleComfortable'))}</button>
              </div>
            </div>
          </div>
          <div class="grid-2" style="margin-top:10px">
            <div class="field">
              <span>${esc(t('settings.themeSurface'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.surface === 'glass' ? 'is-active' : ''}" data-theme-surface="glass">${esc(t('settings.surfaceGlass'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.surface === 'solid' ? 'is-active' : ''}" data-theme-surface="solid">${esc(t('settings.surfaceSolid'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.surface === 'bordered' ? 'is-active' : ''}" data-theme-surface="bordered">${esc(t('settings.surfaceBordered'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.surface === 'flat' ? 'is-active' : ''}" data-theme-surface="flat">${esc(t('settings.surfaceFlat'))}</button>
              </div>
            </div>
            <div class="field">
              <span>${esc(t('settings.themeBgFx'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.bgFx === 'subtle' ? 'is-active' : ''}" data-theme-bgfx="subtle">${esc(t('settings.bgFxSubtle'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.bgFx === 'grid' ? 'is-active' : ''}" data-theme-bgfx="grid">${esc(t('settings.bgFxGrid'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.bgFx === 'aurora' ? 'is-active' : ''}" data-theme-bgfx="aurora">${esc(t('settings.bgFxAurora'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.bgFx === 'none' ? 'is-active' : ''}" data-theme-bgfx="none">${esc(t('settings.bgFxNone'))}</button>
              </div>
            </div>
            <div class="field">
              <span>${esc(t('settings.themeDensity'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.density === 'compact' ? 'is-active' : ''}" data-theme-density="compact">${esc(t('settings.densityCompact'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.density === 'normal' ? 'is-active' : ''}" data-theme-density="normal">${esc(t('settings.densityNormal'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.density === 'spacious' ? 'is-active' : ''}" data-theme-density="spacious">${esc(t('settings.densitySpacious'))}</button>
              </div>
            </div>
            <div class="field">
              <span>${esc(t('settings.themeSidebar'))}</span>
              <div class="seg-pill-row">
                <button type="button" class="seg-pill-btn ${curTheme.sidebar === 'dock' ? 'is-active' : ''}" data-theme-sidebar="dock">${esc(t('settings.sidebarDock'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.sidebar === 'floating' ? 'is-active' : ''}" data-theme-sidebar="floating">${esc(t('settings.sidebarFloating'))}</button>
                <button type="button" class="seg-pill-btn ${curTheme.sidebar === 'minimal' ? 'is-active' : ''}" data-theme-sidebar="minimal">${esc(t('settings.sidebarMinimal'))}</button>
              </div>
            </div>
          </div>
        </section>

        <section class="card ed-span2" data-set-panel="core" ${setHide('core')} style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.sliders} ${esc(t('settings.title'))}</h3></div>
          <label class="field">
            <span>${esc(t('settings.language'))}</span>
            <select class="input" id="set-lang">
              <option value="fa" ${lang === 'fa' ? 'selected' : ''}>فارسی (RTL)</option>
              <option value="en" ${lang === 'en' ? 'selected' : ''}>English (LTR)</option>
            </select>
          </label>
          <div style="padding:10px;border-radius:var(--radius-sm);border:1px solid var(--border-soft);background:var(--card-deep-bg);margin-bottom:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
              <strong style="font-size:12px">${esc(t('settings.coreTitle'))}</strong>
              <span class="nav-badge ltr">${esc(['sing-box', eng.xrayBinaryExists && 'Xray', eng.mihomoBinaryExists && 'Mihomo', eng.hysteriaBinaryExists && 'Hy2', eng.gostBinaryExists && 'GoST'].filter(Boolean).join(' + '))}</span>
            </div>
            <label class="field" style="margin-bottom:6px">
              <span>${esc(t('settings.coreType'))}</span>
              <select class="input" id="set-core-type">
                <option value="sing-box" ${coreType === 'sing-box' ? 'selected' : ''}>${esc(t('settings.coreSingbox'))}</option>
                <option value="xray" ${coreType === 'xray' ? 'selected' : ''}>${esc(t('settings.coreXray'))}</option>
                <option value="mihomo" ${coreType === 'mihomo' ? 'selected' : ''}>${esc(t('settings.coreMihomo'))}</option>
                <option value="hysteria" ${coreType === 'hysteria' ? 'selected' : ''}>Hysteria2 (Standalone QUIC/UDP)</option>
                <option value="gost" ${coreType === 'gost' ? 'selected' : ''}>GoST v3 (Multi-Hop Relay)</option>
              </select>
            </label>
            <label class="field" style="margin-bottom:6px">
              <span>${esc(lang === 'en' ? 'Core Selection Mode' : 'حالت انتخاب هسته')}</span>
              <select class="input" id="set-core-mode">
                <option value="auto" ${(S.coreSelectionMode || 'auto') === 'auto' ? 'selected' : ''}>${esc(lang === 'en' ? 'Automatic (recommended — best compatible core)' : 'خودکار (پیشنهادی — بهترین هسته سازگار)')}</option>
                <option value="ask" ${S.coreSelectionMode === 'ask' ? 'selected' : ''}>${esc(lang === 'en' ? 'Ask Before Switching' : 'پرسش قبل از تغییر هسته')}</option>
                <option value="manual" ${S.coreSelectionMode === 'manual' ? 'selected' : ''}>${esc(lang === 'en' ? 'Manual (warn if incompatible)' : 'دستی (هشدار در صورت ناسازگاری)')}</option>
              </select>
            </label>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
              <small class="caption">${esc(t('settings.coreHint'))}</small>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${eng.xrayBinaryExists === false ? `<button type="button" class="btn primary small" id="set-install-xray" ${(state.S.installer && state.S.installer.running) ? 'disabled' : ''}>${ICONS.plus} ${esc(t('dash.xrayInstall'))}</button>` : `<span class="badge-ok">${esc(t('settings.xrayReady'))}</span>`}
                ${eng.mihomoBinaryExists === false ? `<button type="button" class="btn ghost small" id="set-install-mihomo" ${(state.S.installer && state.S.installer.running) ? 'disabled' : ''}>${ICONS.plus} ${esc(t('dash.mihomoInstall'))}</button>` : `<span class="badge-ok">${esc(t('settings.mihomoReady'))}</span>`}
                ${eng.hysteriaBinaryExists === false ? `<button type="button" class="btn ghost small" id="set-install-hysteria" ${(state.S.installer && state.S.installer.running) ? 'disabled' : ''}>${ICONS.plus} Hysteria2</button>` : `<span class="badge-ok">Hy2 ✓</span>`}
                ${eng.gostBinaryExists === false ? `<button type="button" class="btn ghost small" id="set-install-gost" ${(state.S.installer && state.S.installer.running) ? 'disabled' : ''}>${ICONS.plus} GoST v3</button>` : `<span class="badge-ok">GoST ✓</span>`}
              </div>
            </div>
          </div>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('settings.localPort'))}</span>
              <div style="display:flex;gap:6px">
                <input class="input ltr" type="number" id="set-port" value="${esc(S.localPort || 2080)}">
                <button type="button" class="btn ghost small" id="set-check-port">${esc(t('settings.checkPortBtn'))}</button>
              </div>
            </label>
            <label class="field"><span>${esc(t('settings.tunStack'))}</span>
              <select class="input ltr" id="set-stack">
                ${['mixed', 'gvisor', 'system'].map((v) => `<option value="${v}" ${S.tunStack === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select>
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="set-port-fallback" ${S.autoPortFallback !== false ? 'checked' : ''}><span>${esc(t('settings.autoPortFallback'))}</span></label>
          <div class="ed-grid">
            <label class="field"><span>${esc(t('settings.remoteDns'))}</span><input class="input ltr" id="set-dns" value="${esc(S.remoteDns || '1.1.1.1')}"></label>
            <label class="field"><span>${esc(state.lang === 'en' ? 'Bootstrap DNS (No Loop)' : 'DNS بوت‌استرپ (ضد حلقه)')}</span><input class="input ltr" id="set-bootstrap-dns" list="bootstrap-dns-list" value="${esc(S.bootstrapDns || '1.1.1.1')}" placeholder="1.1.1.1 / 223.5.5.5 / local"></label>
          </div>
          <datalist id="bootstrap-dns-list">
            <option value="1.1.1.1"></option>
            <option value="8.8.8.8"></option>
            <option value="9.9.9.9"></option>
            <option value="223.5.5.5"></option>
            <option value="178.22.122.100"></option>
            <option value="local"></option>
          </datalist>
          <label class="field"><span>${esc(t('settings.testUrl'))}</span><input class="input ltr" id="set-testurl" value="${esc(S.testUrl || '')}"></label>
          <label class="check-row"><input type="checkbox" id="set-ipv6" ${S.ipv6 ? 'checked' : ''}><span>${esc(t('settings.ipv6'))}</span></label>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">
            <label class="check-row" style="flex:1;margin:0"><input type="checkbox" id="set-lan" ${S.allowLan ? 'checked' : ''}><span>${esc(t('settings.allowLan'))}</span></label>
            <button type="button" class="btn ghost small" id="set-lan-btn">${ICONS.qr} ${esc(t('settings.lanOpenBtn'))}</button>
          </div>
          <label class="check-row"><input type="checkbox" id="set-auth" ${S.authEnabled ? 'checked' : ''}><span>${esc(t('settings.authEnabled'))}</span></label>
          <div class="ed-grid">
            <label class="field"><span>${esc(t('settings.authUser'))}</span><input class="input ltr" id="set-user" value="${esc(S.authUser || '')}"></label>
            <label class="field"><span>${esc(t('settings.authPass'))}</span><input class="input ltr" type="password" id="set-pass" value="" placeholder="${S.hasAuthPass ? (lang === 'en' ? '•••••••• (saved)' : '•••••••• (ذخیره شده)') : ''}"></label>
          </div>
        </section>

        <section class="card ed-span2" data-set-panel="advanced" ${setHide('advanced')} style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.shield} ${esc(t('addedFeatures'))}</h3></div>
          <label class="check-row"><input type="checkbox" id="set-frag" ${S.fragmentEnabled ? 'checked' : ''}><span>${esc(t('settings.fragmentEnabled'))}</span></label>
          <div class="ed-grid">
            <label class="field">
              <span>${esc(t('settings.fragmentPreset'))}</span>
              <select class="input" id="set-frag-preset">
                <option value="standard" ${(S.fragmentPreset || 'standard') === 'standard' ? 'selected' : ''}>Standard (200ms)</option>
                <option value="mci_aggressive" ${S.fragmentPreset === 'mci_aggressive' ? 'selected' : ''}>MCI / همراه‌اول (100ms + Record)</option>
                <option value="irancell_balanced" ${S.fragmentPreset === 'irancell_balanced' ? 'selected' : ''}>Irancell / ایرانسل (250ms)</option>
                <option value="telecom_deep" ${S.fragmentPreset === 'telecom_deep' ? 'selected' : ''}>Telecom / مخابرات (350ms + Record)</option>
              </select>
            </label>
            <label class="field">
              <span>${esc(t('settings.fragmentDelay'))}</span>
              <input class="input ltr" id="set-frag-delay" value="${esc(S.fragmentFallbackDelay || '200ms')}" placeholder="200ms">
            </label>
          </div>
          <label class="check-row"><input type="checkbox" id="set-rec-frag" ${S.recordFragment ? 'checked' : ''}><span>${esc(t('settings.recordFragment'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-ts" ${S.trafficShaping && S.trafficShaping.enabled ? 'checked' : ''}><span>${esc(t('settings.trafficShaping'))}</span></label>
          <label class="field">
            <span>${esc(t('ext.chaffSchedLabel'))}</span>
            <select class="input" id="set-stealth-sched">
              ${(() => {
                const sc = (S.trafficShaping && S.trafficShaping.stealthSchedule) || 'off';
                return `
                  <option value="off" ${sc === 'off' ? 'selected' : ''}>${esc(t('ext.chaffSchedOff'))}</option>
                  <option value="night_strict" ${sc === 'night_strict' ? 'selected' : ''}>${esc(t('ext.chaffSchedNight'))}</option>
                  <option value="always_adaptive" ${sc === 'always_adaptive' ? 'selected' : ''}>${esc(t('ext.chaffSchedAdaptive'))}</option>
                `;
              })()}
            </select>
          </label>
          <label class="check-row"><input type="checkbox" id="set-blackout" ${S.blackoutMode ? 'checked' : ''}><span>${esc(t('settings.blackoutMode'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-mux" ${S.muxEnabled ? 'checked' : ''}><span>${esc(t('settings.muxEnabled'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-dns-prot" ${S.dnsLeakProtection !== false ? 'checked' : ''}><span>${esc(t('settings.dnsLeakProtection'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-failover" ${S.autoFailover ? 'checked' : ''}><span>${esc(t('settings.autoFailover'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-micro-fo" ${S.microFailover !== false ? 'checked' : ''}><span>${esc(t('settings.microFailover'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-cb-en" ${S.circuitBreakerEnabled !== false ? 'checked' : ''}><span>${esc(t('settings.circuitBreaker'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-clean-rot" ${S.cleanIpAutoRotate ? 'checked' : ''}><span>${esc(t('settings.cleanIpAutoRotate'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-op-switch" ${S.operatorAutoSwitch !== false ? 'checked' : ''}><span>${esc(t('settings.operatorAutoSwitch'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-geo-isp" ${S.geoIspAutoProfile !== false ? 'checked' : ''}><span>${esc(t('diag.geoIspAuto'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-autostart" ${S.autoStart ? 'checked' : ''}><span>${esc(t('settings.autoStart'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-autoconn" ${S.autoConnect ? 'checked' : ''}><span>${esc(t('settings.autoConnect'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-notify" ${S.desktopNotifications !== false ? 'checked' : ''}><span>${esc(t('settings.desktopNotifications'))}</span></label>
          <label class="check-row"><input type="checkbox" id="set-clipmon" ${S.clipboardMonitor ? 'checked' : ''}><span>${esc(t('settings.clipboardMonitor'))}</span></label>
          <label class="field"><span>${esc(t('settings.failoverThreshold'))}</span><input class="input ltr" type="number" min="1" max="10" id="set-fo-th" value="${esc(S.failoverThreshold || 3)}"></label>
          ${elev && elev.supported ? `
            <div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid var(--border-soft)">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
                <strong style="font-size:12px">${esc(t('settings.elevatedTitle'))}</strong>
                <span class="nav-badge">${esc(elev.isAdmin ? t('settings.elevatedAdminOk') : elev.installed ? t('settings.elevatedTaskReady') : t('settings.elevatedTaskMissing'))}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${!elev.installed ? `<button type="button" class="btn ghost small" id="elev-install">${esc(t('settings.elevatedInstall'))}</button>` : ''}
                ${elev.installed && !elev.isAdmin ? `<button type="button" class="btn primary small" id="elev-relaunch">${esc(t('settings.elevatedRelaunch'))}</button>` : ''}
                ${elev.installed ? `<button type="button" class="btn danger-ghost small" id="elev-remove">${esc(t('settings.elevatedRemove'))}</button>` : ''}
              </div>
            </div>
          ` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
            <button type="button" class="btn primary" id="set-save">${esc(t('settings.saveSettings'))}</button>
            <button type="button" class="btn ghost" id="set-cleanup">${esc(t('settings.cleanupProxy'))}</button>
            <button type="button" class="btn ghost" id="set-core-upd">${esc(t('settings.coreUpdate'))}</button>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-soft);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px">
            <div>
              <strong style="font-size:12.5px">${esc(lang === 'en' ? 'Sayeban Version' : 'نسخه برنامه سایه‌بان')}: <span class="ltr">v${esc((state.S.app && state.S.app.version) || '3.2.0')}</span></strong>
              <div class="caption" id="set-update-status">${esc(lang === 'en' ? 'Check for newer releases or view changelog' : 'بررسی انتشار نسخه جدید یا مشاهده تاریخچه تغییرات')}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn ghost small" id="set-check-update">${ICONS.refresh} ${esc(lang === 'en' ? 'Check for Update' : 'بررسی آپدیت')}</button>
              <button type="button" class="btn ghost small" id="set-open-changelog">${ICONS.route} ${esc(lang === 'en' ? 'Changelog' : 'تغییرات نسخه‌ها')}</button>
            </div>
          </div>
        </section>

        <section class="card ed-span2" data-set-panel="presets" ${setHide('presets')} style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.zap} ${esc(t('settings.presetsTitle'))}</h3></div>
          <div class="preset-grid">
            ${presets.map((p) => `
              <div class="preset-card">
                <div>
                  <strong>${esc(lang === 'en' ? p.nameEn : p.nameFa)}</strong>
                  <div class="caption">${esc(lang === 'en' ? p.descEn : p.descFa)}</div>
                </div>
                <button type="button" class="btn ghost small" data-apply-preset="${esc(p.id)}">${esc(t('settings.applyPreset'))}</button>
              </div>
            `).join('')}
          </div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-soft)">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:8px">${esc(t('settings.customProfilesTitle'))}</div>
            <div style="display:flex;gap:8px;margin-bottom:10px">
              <input class="input" id="prof-name" placeholder="${esc(t('settings.profileNamePlaceholder'))}" style="max-width:260px">
              <button type="button" class="btn primary small" id="prof-save-btn">${ICONS.plus} ${esc(t('settings.saveProfile'))}</button>
            </div>
            <div class="node-list">
              ${profiles.map((pr) => `
                <div class="node-row" style="padding:8px 12px">
                  <strong>${esc(pr.name)}</strong>
                  <div style="display:flex;gap:6px">
                    <button type="button" class="btn ghost small" data-prof-apply="${esc(pr.id)}">${esc(t('common.apply'))}</button>
                    <button type="button" class="icon-btn is-danger" data-prof-del="${esc(pr.id)}">${ICONS.trash}</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        </section>

        <section class="card ed-span2" data-set-panel="backup" ${setHide('backup')} style="grid-column:1 / -1">
          <div class="card-head-row"><h3 class="card-title">${ICONS.shield} ${esc(t('settings.backupTitle'))}</h3></div>
          <p class="caption" style="margin-top:0">${esc(t('settings.backupSub'))}</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <button type="button" class="btn primary small" id="set-open-profile-bundle">${ICONS.shield} ${esc(lang === 'en' ? 'Portable Full Profile (Encrypted)' : 'پروفایل کامل قابل‌انتقال (رمزگذاری‌شده)')}</button>
            <button type="button" class="btn ghost small" id="set-open-watchdog">${ICONS.activity} ${esc(lang === 'en' ? 'Auto-Healing Watchdog' : 'پایشگر سلامت خودکار')}</button>
            <button type="button" class="btn ghost small" id="set-open-data-quota">${ICONS.shield} ${esc(lang === 'en' ? 'Bandwidth Quota Rules' : 'قوانین سقف حجم')}</button>
            <button type="button" class="btn ghost small" id="set-open-hotkeys">${ICONS.zap} ${esc(lang === 'en' ? 'Global Hotkeys' : 'کلیدهای میانبر سراسری')}</button>
            <button type="button" class="btn ghost small" id="set-open-leak-audit">${ICONS.shield} ${esc(lang === 'en' ? 'IPv6/DNS/WebRTC Leak Check' : 'بررسی نشت IPv6/DNS/WebRTC')}</button>
            <button type="button" class="btn ghost small" id="set-open-feed-sched">${ICONS.refresh} ${esc(lang === 'en' ? 'Free-Feed Auto Schedule' : 'زمان‌بندی خودکار منابع رایگان')}</button>
            <button type="button" class="btn ghost small" id="set-open-hourly">${ICONS.globe} ${esc(lang === 'en' ? '24h Stability Chart' : 'مقایسه ۲۴ ساعته سرورها')}</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <input type="password" class="input ltr" id="bak-pass" placeholder="${esc(t('settings.backupPassPlaceholder'))}" style="max-width:240px">
            <button type="button" class="btn primary small" id="bak-export">${ICONS.copy} ${esc(t('settings.backupExportBtn'))}</button>
            <label class="btn ghost small" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px">
              ${ICONS.plus} ${esc(t('settings.backupImportBtn'))}
              <input type="file" id="bak-file" accept=".json,.sayeban.json" hidden>
            </label>
            <label class="check-row" style="margin:0">
              <input type="checkbox" id="bak-merge">
              <span>${esc(t('settings.backupMerge'))}</span>
            </label>
          </div>
        </section>

        <section class="card ed-span2" data-set-panel="backup" ${setHide('backup')} style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.activity || ICONS.zap} ${esc(lang === 'en' ? 'Usage Report (Daily / Monthly / Node)' : 'گزارش مصرف ترافیک (روزانه، ماهانه، سرور و اپ)')}</h3>
            <button type="button" class="btn ghost small" id="usage-refresh-btn">${ICONS.refresh} ${esc(lang === 'en' ? 'Refresh' : 'به‌روزرسانی')}</button>
          </div>
          <div id="usage-report-box" class="caption">${esc(lang === 'en' ? 'Click Refresh to load usage breakdown.' : 'برای مشاهده تفکیک مصرف روزانه/ماهانه، اپ‌ها، سرورها و کشورها دکمه به‌روزرسانی را بزنید.')}</div>
        </section>

        <section class="card ed-span2" data-set-panel="presets" ${setHide('presets')} style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.zap} ${esc(lang === 'en' ? 'Automation Profiles (Time / Network)' : 'پروفایل‌های اتوماسیون (زمان‌بندی / شبکه)')}</h3>
            <button type="button" class="btn ghost small" id="auto-rule-eval">${esc(lang === 'en' ? 'Test Match Now' : 'بررسی تطابق فعلی')}</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px">
            <input class="input" id="ar-name" style="width:160px" placeholder="${esc(lang === 'en' ? 'Rule name' : 'نام قانون')}">
            <select class="input" id="ar-trigger" style="width:auto">
              <option value="time">${esc(lang === 'en' ? 'Time Window' : 'بازه زمانی')}</option>
              <option value="network">${esc(lang === 'en' ? 'Wi-Fi / Network' : 'نام شبکه / Wi-Fi')}</option>
            </select>
            <input class="input ltr" id="ar-start" value="23:00" style="width:82px" placeholder="HH:MM">
            <input class="input ltr" id="ar-end" value="07:00" style="width:82px" placeholder="HH:MM">
            <input class="input" id="ar-net" style="width:130px" placeholder="${esc(lang === 'en' ? 'Network match' : 'مثلاً Wi-Fi')}">
            <select class="input" id="ar-action" style="width:auto">
              <option value="theme">${esc(lang === 'en' ? 'Switch Theme' : 'تغییر تم')}</option>
              <option value="gaming">${esc(lang === 'en' ? 'Gaming Mode' : 'حالت بازی')}</option>
              <option value="blackout">${esc(lang === 'en' ? 'Blackout Mode' : 'حالت بقا')}</option>
              <option value="killswitch">${esc(lang === 'en' ? 'Kill Switch' : 'سوئیچ قطع')}</option>
            </select>
            <input class="input ltr" id="ar-val" value="stealth-oled" style="width:130px" placeholder="stealth-oled">
            <button type="button" class="btn primary small" id="auto-rule-add">${esc(lang === 'en' ? 'Add Rule' : 'افزودن قانون')}</button>
          </div>
          ${((S.automationRules || []).length) ? (S.automationRules || []).map((ar) => `
            <div class="auto-rule-card">
              <div>
                <strong>${esc(ar.name)}</strong>
                <small class="caption ltr"> · ${ar.triggerType === 'time' ? `${esc(ar.startTime)}–${esc(ar.endTime)}` : `net:${esc(ar.networkMatch)}`} → ${esc(ar.actionType)}(${esc(ar.actionValue)})</small>
              </div>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn ghost small" data-ar-toggle="${esc(ar.id)}">${ar.enabled ? (lang === 'en' ? 'Enabled' : 'فعال') : (lang === 'en' ? 'Paused' : 'متوقف')}</button>
                <button type="button" class="btn ghost small" data-ar-del="${esc(ar.id)}">${esc(lang === 'en' ? 'Delete' : 'حذف')}</button>
              </div>
            </div>
          `).join('') : `<small class="caption">${esc(lang === 'en' ? 'No automation rules yet.' : 'هنوز قانون اتوماسیونی ثبت نشده است.')}</small>`}
        </section>

        <section class="card ed-span2" data-set-panel="backup" ${setHide('backup')} style="grid-column:1 / -1">
          <div class="card-head-row">
            <h3 class="card-title">${ICONS.refresh} ${esc(lang === 'en' ? 'Reset Settings & Recovery' : 'بازنشانی تنظیمات و بازیابی (رفع تداخل GFW)')}</h3>
          </div>
          <p class="caption" style="margin-top:0">${esc(lang === 'en' ? 'If GFW rules or routing tweaks break your configs, reset them cleanly without deleting your servers.' : 'اگر قوانین GFW یا تغییرات مسیریابی باعث شده کانفیگ‌ها وصل شوند ولی دیتایی رد نشود، از دکمه‌های زیر استفاده کنید.')}</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px">
            <button type="button" class="btn ghost small" id="set-reset-gfw">${ICONS.shield} ${esc(lang === 'en' ? 'Reset GFW & Routing Rules (Keep Servers)' : 'ریست قوانین GFW و مسیریابی (حفظ سرورها)')}</button>
            <button type="button" class="btn ghost small" id="set-reset-settings">${ICONS.refresh} ${esc(lang === 'en' ? 'Reset App Settings (Keep Servers)' : 'ریست تنظیمات برنامه (حفظ سرورها)')}</button>
            <button type="button" class="btn danger-ghost small" id="set-reset-factory">${ICONS.trash} ${esc(lang === 'en' ? 'Full Factory Reset' : 'بازنشانی کامل کارخانه')}</button>
          </div>
        </section>
      </div>
    `;

    const setSettingsTab = (tabId) => {
      state.settingsTab = tabId || 'themes';
      $$('[data-set-tab]', root).forEach((btn) => {
        const active = btn.dataset.setTab === state.settingsTab;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      $$('[data-set-panel]', root).forEach((el) => {
        el.hidden = state.settingsTab !== 'all' && el.dataset.setPanel !== state.settingsTab;
      });
    };
    $$('[data-set-tab]', root).forEach((btn) => btn.addEventListener('click', () => setSettingsTab(btn.dataset.setTab)));
    $('#theme-rand-btn', root)?.addEventListener('click', () => {
      const mood = $('#theme-rand-mood', root)?.value || 'all';
      const generated = generateRandomTheme(mood, true);
      if ($('#theme-custom-name', root)) $('#theme-custom-name', root).value = generated.name;
      renderSettings();
    });
    $('#theme-autorotate-sel', root)?.addEventListener('change', (e) => {
      try { localStorage.setItem('sayeban_theme_autorotate', e.target.value || 'off'); } catch {}
      syncThemeAutoRotate();
      toast(e.target.value === 'off'
        ? (lang === 'en' ? 'Auto-rotate disabled' : 'چرخش خودکار تم غیرفعال شد')
        : (lang === 'en' ? 'Auto-rotate theme enabled' : 'چرخش خودکار تم فعال شد'), 'ok');
    });

    $$('[data-theme-preset]', root).forEach((b) => {
      b.addEventListener('click', () => {
        const pr = THEME_PRESETS.find((x) => x.id === b.dataset.themePreset) || THEME_PRESETS[0];
        const keptSkin = curTheme.skin || document.documentElement.getAttribute('data-skin') || 'classic';
        applyThemePrefs({
          preset: pr.id,
          accent: pr.accent,
          radius: pr.radius || 'balanced',
          fontScale: curTheme.fontScale || 'normal',
          surface: pr.surface || 'glass',
          density: pr.density || 'normal',
          bgFx: pr.bgFx || 'subtle',
          sidebar: pr.sidebar || 'dock',
          skin: keptSkin,
        }, true);
        renderSettings();
      });
    });
    $('#set-theme-accent', root)?.addEventListener('change', (e) => {
      applyThemePrefs({ ...curTheme, accent: e.target.value }, true);
      renderSettings();
    });
    $$('[data-theme-radius]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, radius: b.dataset.themeRadius }, true);
        renderSettings();
      });
    });
    $$('[data-theme-scale]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, fontScale: b.dataset.themeScale }, true);
        renderSettings();
      });
    });
    $$('[data-theme-surface]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, surface: b.dataset.themeSurface }, true);
        renderSettings();
      });
    });
    $$('[data-theme-bgfx]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, bgFx: b.dataset.themeBgfx }, true);
        renderSettings();
      });
    });
    $$('[data-theme-density]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, density: b.dataset.themeDensity }, true);
        renderSettings();
      });
    });
    $$('[data-theme-sidebar]', root).forEach((b) => {
      b.addEventListener('click', () => {
        applyThemePrefs({ ...curTheme, sidebar: b.dataset.themeSidebar }, true);
        renderSettings();
      });
    });
    if (window.SayebanV35UI && $('#set-skin-grid-wrap', root)) {
      window.SayebanV35UI.bindSkinSelector($('#set-skin-grid-wrap', root), {
        onSelect: (skinId) => {
          applyThemePrefs({ ...curTheme, skin: skinId }, true);
          renderSettings();
        },
      });
    }
    $('#set-open-profile-bundle', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openProfileBundleModal?.({ toast, onImported: async () => { await refreshStateQuiet(); renderSettings(); } });
    });
    $('#set-open-watchdog', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openWatchdogModal?.({ toast, onUpdated: refreshStateQuiet });
    });
    $('#set-open-data-quota', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openDataQuotaModal?.({ toast, onUpdated: refreshStateQuiet });
    });
    $('#set-open-hotkeys', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openGlobalHotkeysModal?.({ toast, onUpdated: refreshStateQuiet });
    });
    $('#set-open-leak-audit', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openLeakAuditModal?.({
        toast,
        onResult: (dns) => { state.dnsLeak = dns; syncChrome(); },
      });
    });
    $('#set-open-feed-sched', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openFreeFeedScheduleModal?.({ toast, onUpdated: refreshStateQuiet });
    });
    $('#set-open-hourly', root)?.addEventListener('click', () => {
      window.SayebanV35UI?.openHourlyHistoryModal?.({ toast });
    });
    $('#set-theme-reset', root)?.addEventListener('click', () => {
      applyThemePrefs({
        preset: 'midnight-teal', accent: '#2dd4bf', radius: 'balanced', fontScale: 'normal',
        surface: 'glass', density: 'normal', bgFx: 'subtle', sidebar: 'dock', skin: 'classic',
      }, true);
      renderSettings();
    });
    $('#set-install-xray', root)?.addEventListener('click', () => runInstall('install-xray'));
    $('#set-install-mihomo', root)?.addEventListener('click', () => runInstall('install-mihomo'));
    $('#set-install-hysteria', root)?.addEventListener('click', () => runInstall('install-hysteria'));
    $('#set-install-gost', root)?.addEventListener('click', () => runInstall('install-gost'));
    $('#theme-custom-save', root)?.addEventListener('click', async () => {
      const name = ($('#theme-custom-name', root)?.value || '').trim();
      if (!name) return toast(lang === 'en' ? 'Enter a theme name' : 'نام تم را وارد کنید', 'err');
      try {
        const res = await api('POST', '/api/themes/custom', { action: 'save', name, theme: curTheme });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? 'Custom theme saved' : 'تم سفارشی ذخیره شد', 'ok');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#theme-custom-export', root)?.addEventListener('click', () => {
      const list = (S.customThemes || []);
      const blob = new Blob([JSON.stringify({ app: 'Sayeban', themes: list }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'sayeban-custom-themes.json';
      a.click();
    });
    $('#theme-custom-import', root)?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const obj = JSON.parse(await f.text());
        const themes = Array.isArray(obj) ? obj : (obj.themes || [obj]);
        const res = await api('POST', '/api/themes/custom', { action: 'import', themes });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? `Imported ${res.imported} theme(s)` : `${fmtNum(res.imported)} تم سفارشی وارد شد`, 'ok');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-ct-apply]', root).forEach((b) => b.addEventListener('click', () => {
      const ct = (S.customThemes || []).find((x) => x.id === b.dataset.ctApply);
      if (!ct) return;
      const keptSkin = ct.skin || curTheme.skin || document.documentElement.getAttribute('data-skin') || 'classic';
      applyThemePrefs({ ...ct, skin: keptSkin, preset: `custom:${ct.id}` }, true);
      renderSettings();
    }));
    $$('[data-ct-del]', root).forEach((b) => b.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/themes/custom', { action: 'delete', id: b.dataset.ctDel });
        if (res.state) state.S = res.state;
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    }));
    $('#usage-refresh-btn', root)?.addEventListener('click', async () => {
      const box = $('#usage-report-box', root);
      if (!box) return;
      try {
        const rep = await api('GET', '/api/usage');
        const fmtB = (n) => (typeof fmtBytes === 'function' ? fmtBytes(n) : `${Math.round((n || 0) / 1024)} KB`);
        const renderBars = (list) => {
          if (!list || !list.length) return `<span class="caption">—</span>`;
          const mx = Math.max(1, ...list.map((x) => x.bytes || 0));
          return list.map((x) => `<div class="usage-bar-row"><span class="ltr">${esc(x.name)}</span><div class="usage-bar-track"><div class="usage-bar-fill" style="width:${Math.max(4, Math.round((x.bytes / mx) * 100))}%"></div></div><span class="ltr">${esc(fmtB(x.bytes))}</span></div>`).join('');
        };
        box.innerHTML = `
          <div class="grid-3" style="margin-bottom:10px">
            <div class="catalog-card"><small class="caption">${lang === 'en' ? 'Today' : 'امروز'}</small><strong class="ltr">${esc(fmtB(rep.today.total))}</strong></div>
            <div class="catalog-card"><small class="caption">${lang === 'en' ? 'This Month' : 'این ماه'}</small><strong class="ltr">${esc(fmtB(rep.month.total))}</strong></div>
            <div class="catalog-card"><small class="caption">${lang === 'en' ? 'Total Recorded' : 'کل ثبت‌شده'}</small><strong class="ltr">${esc(fmtB(rep.total.total))}</strong></div>
          </div>
          <div class="grid-3">
            <div><strong style="font-size:12px;display:block;margin-bottom:6px">${lang === 'en' ? 'Top Apps' : 'برنامه‌های پرمصرف'}</strong>${renderBars(rep.topApps)}</div>
            <div><strong style="font-size:12px;display:block;margin-bottom:6px">${lang === 'en' ? 'Top Servers' : 'سرورهای پرمصرف'}</strong>${renderBars(rep.topNodes)}</div>
            <div><strong style="font-size:12px;display:block;margin-bottom:6px">${lang === 'en' ? 'Top Countries' : 'کشورهای پرمصرف'}</strong>${renderBars(rep.topCountries)}</div>
          </div>`;
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#auto-rule-add', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/automation', {
          action: 'save',
          name: $('#ar-name', root)?.value || '',
          triggerType: $('#ar-trigger', root)?.value || 'time',
          startTime: $('#ar-start', root)?.value || '23:00',
          endTime: $('#ar-end', root)?.value || '07:00',
          networkMatch: $('#ar-net', root)?.value || '',
          actionType: $('#ar-action', root)?.value || 'theme',
          actionValue: $('#ar-val', root)?.value || 'stealth-oled',
        });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? 'Automation rule saved' : 'قانون اتوماسیون اضافه شد', 'ok');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#auto-rule-eval', root)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/automation', { action: 'evaluate' });
        const matched = res.matched || [];
        toast(matched.length ? `${matched.length} rule(s) matched: ${matched.map((x) => x.name).join(', ')}` : (lang === 'en' ? 'No rules matched right now' : 'الان هیچ قانونی منطبق نیست'), matched.length ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-ar-toggle]', root).forEach((b) => b.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/automation', { action: 'toggle', id: b.dataset.arToggle });
        if (res.state) state.S = res.state;
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    }));
    $$('[data-ar-del]', root).forEach((b) => b.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/automation', { action: 'delete', id: b.dataset.arDel });
        if (res.state) state.S = res.state;
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    }));
    $('#set-check-update', root)?.addEventListener('click', async () => {
      const statusEl = $('#set-update-status', root);
      if (statusEl) statusEl.textContent = lang === 'en' ? 'Checking...' : 'در حال بررسی...';
      try {
        const res = await api('GET', '/api/app-update/check');
        if (statusEl) {
          statusEl.textContent = res.updateAvailable
            ? (lang === 'en' ? `New version available: v${res.latestVersion}` : `نسخه جدید در دسترس است: v${res.latestVersion}`)
            : (res.message || (lang === 'en' ? `Up to date (v${res.currentVersion})` : `برنامه به‌روز است (v${res.currentVersion})`));
        }
        toast(res.updateAvailable ? `v${res.latestVersion}` : (res.message || 'Up to date'), res.updateAvailable ? 'ok' : 'info');
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
        toast(err.message, 'err');
      }
    });
    $('#set-open-changelog', root)?.addEventListener('click', openChangelogModal);
    const openResetConfirm = (scope) => {
      const mRoot = $('#modal-root');
      if (!mRoot) return;
      const isFactory = scope === 'factory';
      mRoot.hidden = false;
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="rst-bg">
          <div class="modal-card" style="max-width:460px">
            <div class="modal-head">
              <h3>${esc(isFactory ? (lang === 'en' ? 'Confirm Full Factory Reset' : 'تأیید بازنشانی کامل کارخانه') : (lang === 'en' ? 'Confirm Reset' : 'تأیید بازنشانی'))}</h3>
              <button type="button" class="icon-btn" id="rst-x">✕</button>
            </div>
            <div class="modal-body">
              <p class="caption" style="margin:0">${esc(isFactory
                ? (lang === 'en' ? 'This stops all engines and removes all saved configs, subscriptions, rules, and settings.' : 'تمام موتورها متوقف می‌شوند و همه کانفیگ‌ها، اشتراک‌ها، قوانین و تنظیمات حذف خواهند شد.')
                : scope === 'gfw'
                  ? (lang === 'en' ? 'All GFW/routing rules and Split-DNS overrides will be cleared. Your servers remain untouched.' : 'همه قوانین GFW، مسیریابی دستی و Split-DNS پاک‌سازی می‌شوند اما سرورهای شما باقی می‌مانند.')
                  : (lang === 'en' ? 'App settings will return to clean defaults. Your servers and subscriptions remain untouched.' : 'تنظیمات برنامه به پیش‌فرض برمی‌گردد اما سرورها و اشتراک‌های شما باقی می‌مانند.'))}</p>
            </div>
            <div class="modal-foot" style="display:flex;gap:8px;justify-content:flex-end">
              <button type="button" class="btn ghost small" id="rst-cancel">${esc(t('common.close'))}</button>
              <button type="button" class="btn ${isFactory ? 'danger-ghost' : 'primary'} small" id="rst-go">${esc(lang === 'en' ? 'Reset Now' : 'انجام بازنشانی')}</button>
            </div>
          </div>
        </div>`;
      const closeR = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
      $('#rst-x', mRoot)?.addEventListener('click', closeR);
      $('#rst-cancel', mRoot)?.addEventListener('click', closeR);
      $('#rst-bg', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'rst-bg') closeR(); });
      $('#rst-go', mRoot)?.addEventListener('click', async () => {
        try {
          const res = await api('POST', '/api/settings/reset', { scope, confirmFactory: isFactory });
          if (res.state) state.S = res.state;
          closeR();
          toast(lang === 'en' ? 'Reset completed' : 'بازنشانی با موفقیت انجام شد', 'ok');
          renderSettings();
        } catch (err) { toast(err.message, 'err'); }
      });
    };
    $('#set-reset-gfw', root)?.addEventListener('click', () => openResetConfirm('gfw'));
    $('#set-reset-settings', root)?.addEventListener('click', () => openResetConfirm('settings'));
    $('#set-reset-factory', root)?.addEventListener('click', () => openResetConfirm('factory'));
    $('#set-lang', root)?.addEventListener('change', (e) => {
      applyLanguageImmediate(e.target.value, true);
    });
    $('#set-check-port', root)?.addEventListener('click', async () => {
      const p = Number($('#set-port', root).value || 2080);
      try {
        const res = await api('GET', `/api/port/check?port=${p}`);
        toast(res.free ? `Port ${p}: Free` : `Port ${p}: Occupied (${res.error || 'in use'})`, res.free ? 'ok' : 'err');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-lan-btn', root)?.addEventListener('click', openLanShareModal);
    $('#elev-install', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'install' });
        toast(r.message || t('common.success'), 'ok');
        state.elevatedStatus = await api('GET', '/api/system/elevated-task');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#elev-relaunch', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'relaunch' });
        toast(r.message || t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#elev-remove', root)?.addEventListener('click', async () => {
      try {
        const r = await api('POST', '/api/system/elevated-task', { action: 'remove' });
        toast(r.message || t('common.success'), 'ok');
        state.elevatedStatus = await api('GET', '/api/system/elevated-task');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-frag-preset', root)?.addEventListener('change', (e) => {
      const v = e.target.value;
      const delayEl = $('#set-frag-delay', root);
      const recEl = $('#set-rec-frag', root);
      if (v === 'mci_aggressive') {
        if (delayEl) delayEl.value = '100ms';
        if (recEl) recEl.checked = true;
      } else if (v === 'irancell_balanced') {
        if (delayEl) delayEl.value = '250ms';
        if (recEl) recEl.checked = false;
      } else if (v === 'telecom_deep') {
        if (delayEl) delayEl.value = '350ms';
        if (recEl) recEl.checked = true;
      } else {
        if (delayEl) delayEl.value = '200ms';
        if (recEl) recEl.checked = false;
      }
    });
    const applySettingsCoreLocks = (coreId) => {
      const f = getCoreFeatureSupport(coreId);
      const label = CORE_DISPLAY_SHORT[coreId] || coreId;
      const noteText = lang === 'en' ? `Not supported in ${label}` : `در ${label} پشتیبانی نمی‌شود`;
      const setLocked = (el, supported) => {
        if (!el) return;
        el.disabled = !supported;
        const wrap = el.closest('.check-row, .field');
        if (!wrap) return;
        wrap.classList.toggle('is-core-disabled', !supported);
        let note = wrap.querySelector('.core-lock-note');
        if (!supported) {
          if (!note) {
            note = document.createElement('span');
            note.className = 'core-lock-note';
            const host = wrap.querySelector('span') || wrap;
            host.appendChild(note);
          }
          note.textContent = noteText;
        } else if (note) {
          note.remove();
        }
      };
      setLocked($('#set-stack', root), f.tun);
      setLocked($('#set-frag', root), f.fragment);
      setLocked($('#set-frag-preset', root), f.fragment);
      setLocked($('#set-frag-delay', root), f.fragment);
      setLocked($('#set-rec-frag', root), f.recordFragment);
      setLocked($('#set-mux', root), f.mux);
    };
    applySettingsCoreLocks($('#set-core-type', root)?.value || 'sing-box');
    $('#set-core-type', root)?.addEventListener('change', (e) => applySettingsCoreLocks(e.target.value));
    $('#set-save', root)?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/settings', {
          settings: {
            coreType: $('#set-core-type', root)?.value || 'sing-box',
            coreSelectionMode: $('#set-core-mode', root)?.value || 'auto',
            localPort: Number($('#set-port', root).value),
            autoPortFallback: $('#set-port-fallback', root).checked,
            tunStack: $('#set-stack', root).value,
            remoteDns: $('#set-dns', root).value.trim(),
            bootstrapDns: ($('#set-bootstrap-dns', root)?.value || '').trim(),
            testUrl: $('#set-testurl', root).value.trim(),
            ipv6: $('#set-ipv6', root).checked,
            allowLan: $('#set-lan', root).checked,
            authEnabled: $('#set-auth', root).checked,
            authUser: $('#set-user', root).value.trim(),
            authPass: $('#set-pass', root).value,
            fragmentEnabled: $('#set-frag', root).checked,
            fragmentPreset: $('#set-frag-preset', root).value,
            fragmentFallbackDelay: $('#set-frag-delay', root).value.trim() || '200ms',
            recordFragment: $('#set-rec-frag', root).checked,
            blackoutMode: $('#set-blackout', root).checked,
            trafficShaping: {
              enabled: $('#set-ts', root).checked,
              stealthSchedule: $('#set-stealth-sched', root)?.value || 'off',
            },
            muxEnabled: $('#set-mux', root).checked,
            dnsLeakProtection: $('#set-dns-prot', root).checked,
            autoFailover: $('#set-failover', root).checked,
            microFailover: $('#set-micro-fo', root).checked,
            circuitBreakerEnabled: $('#set-cb-en', root).checked,
            cleanIpAutoRotate: $('#set-clean-rot', root).checked,
            operatorAutoSwitch: $('#set-op-switch', root).checked,
            geoIspAutoProfile: $('#set-geo-isp', root)?.checked !== false,
            autoStart: $('#set-autostart', root).checked,
            autoConnect: $('#set-autoconn', root).checked,
            desktopNotifications: $('#set-notify', root).checked,
            clipboardMonitor: $('#set-clipmon', root).checked,
            failoverThreshold: Number($('#set-fo-th', root).value || 3),
          },
        });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-apply-preset]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/advisor/preset', { id: b.dataset.applyPreset });
          toast(t('common.success'), 'ok');
          await refreshAdvisor();
          renderSettings();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $('#prof-save-btn', root)?.addEventListener('click', async () => {
      const name = ($('#prof-name', root)?.value || '').trim();
      if (!name) return;
      try {
        await api('POST', '/api/profiles', { action: 'save', name });
        toast(t('common.success'), 'ok');
        renderSettings();
      } catch (err) { toast(err.message, 'err'); }
    });
    $$('[data-prof-apply]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await api('POST', '/api/profiles', { action: 'apply', id: b.dataset.profApply });
          toast(t('common.success'), 'ok');
          renderSettings();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
    $$('[data-prof-del]', root).forEach((b) => {
      b.addEventListener('click', async () => {
        await api('POST', '/api/profiles', { action: 'delete', id: b.dataset.profDel });
        renderSettings();
      });
    });
    $('#bak-export', root)?.addEventListener('click', async () => {
      try {
        const password = $('#bak-pass', root)?.value || '';
        const res = await api('POST', '/api/backup/export', { password });
        const blob = new Blob([JSON.stringify(res.envelope, null, 2)], { type: 'application/json;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = res.filename || 'sayeban-backup.sayeban.json';
        a.click();
        toast(t('common.success'), 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#bak-file', root)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const content = await file.text();
        const password = $('#bak-pass', root)?.value || '';
        const merge = Boolean($('#bak-merge', root)?.checked);
        await api('POST', '/api/backup/import', { content, password, merge });
        toast(t('common.success'), 'ok');
        refreshAdvisor();
        renderActiveView();
      } catch (err) {
        toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });
    $('#set-cleanup', root)?.addEventListener('click', async () => {
      try { const r = await api('POST', '/api/system-proxy/cleanup', {}); toast(r.message || t('common.success'), 'ok'); } catch (err) { toast(err.message, 'err'); }
    });
    $('#set-core-upd', root)?.addEventListener('click', async () => {
      try {
        const r = await api('GET', '/api/tools');
        const xInfo = eng.xrayBinaryExists ? ' · Xray Ready' : ' · Xray Missing';
        toast(`${r.current}${r.latest ? ` · Latest: ${r.latest.version}` : ''}${xInfo}`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  /* ------------------------------- Actions --------------------------------- */
  async function runInstall(action) {
    if (state.busy.install) return;
    state.busy.install = true;
    try {
      const r = await api('POST', '/api/tools', { action });
      toast(r.message || t('common.success'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.install = false;
      if (state.view === 'dashboard') renderDashboard(); else renderActiveView();
    }
  }

  async function installSidecarBinary(kind) {
    if (state.busy.sidecarInstall || (state.S && state.S.installer && state.S.installer.running)) return;
    state.busy.sidecarInstall = kind;
    if (state.view === 'extensions') renderExtensions();
    try {
      const r = await api('POST', `/api/sidecars/${encodeURIComponent(kind)}/install`, {});
      toast(r.message || t('common.success'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.sidecarInstall = null;
      if (state.view === 'extensions') renderExtensions();
    }
  }

  function showCoreSwitchConfirm(info) {
    return new Promise((resolve) => {
      const root = $('#modal-root');
      if (!root) { resolve(false); return; }
      const lang = I18N.getLang();
      const fromCore = (info && info.currentCore) || '—';
      const toCore = (info && info.recommendedCore) || '—';
      const analysis = (info && info.analysis) || {};
      const reason = (info && (info.reason || analysis.reason || info.error)) || (lang === 'en' ? 'No additional compatibility details available.' : 'توضیح تکمیلی در دسترس نیست.');
      const compatStatus = analysis.status || (info && info.compatibilityStatus) || 'compatible';
      const recInstalled = analysis.recommendedCoreInstalled !== false;
      const statusLabel = compatStatus === 'compatible'
        ? (lang === 'en' ? 'Compatible' : 'سازگار')
        : (compatStatus === 'requires_install' ? (lang === 'en' ? 'Needs Install' : 'نیاز به نصب') : compatStatus);
      root.hidden = false;
      root.innerHTML = `
        <div class="modal-backdrop" id="cs-backdrop">
          <div class="modal-card" role="dialog" aria-modal="true" style="max-width:460px">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'Core Switch Required' : 'پیشنهاد تغییر خودکار هسته')}</h3>
              <button type="button" class="icon-btn" id="cs-close" aria-label="Close">✕</button>
            </div>
            <div class="modal-body" style="padding:14px 18px;font-size:13px;line-height:1.7">
              <p>${esc(lang === 'en'
                ? `This configuration works best with "${toCore}" instead of "${fromCore}".`
                : `این کانفیگ با هسته «${toCore}» به جای «${fromCore}» سازگارتر است.`)}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">
                <span class="badge">${esc(lang === 'en' ? `Status: ${statusLabel}` : `وضعیت: ${statusLabel}`)}</span>
                <span class="badge ${recInstalled ? 'ok' : 'warn'}">${esc(recInstalled ? (lang === 'en' ? 'Installed' : 'نصب‌شده') : (lang === 'en' ? 'Not Installed' : 'نصب‌نشده'))}</span>
              </div>
              <p class="caption" style="margin:6px 0 0">${esc(reason)}</p>
            </div>
            <div class="modal-foot" style="display:flex;gap:8px;justify-content:flex-end;padding:12px 18px">
              <button type="button" class="btn ghost small" id="cs-cancel">${esc(lang === 'en' ? 'Cancel' : 'انصراف')}</button>
              <button type="button" class="btn primary small" id="cs-ok" ${recInstalled ? '' : 'disabled'}>${esc(lang === 'en' ? `Switch to ${toCore}` : `تغییر به ${toCore} و اتصال`)}</button>
            </div>
          </div>
        </div>
      `;
      const done = (val) => { root.hidden = true; root.innerHTML = ''; resolve(val); };
      $('#cs-close', root)?.addEventListener('click', () => done(false));
      $('#cs-cancel', root)?.addEventListener('click', () => done(false));
      $('#cs-backdrop', root)?.addEventListener('click', (e) => { if (e.target.id === 'cs-backdrop') done(false); });
      $('#cs-ok', root)?.addEventListener('click', () => done(true));
    });
  }

  async function toggleConnection() {
    if (!state.S || state.busy.connect) return;
    state.busy.connect = true;
    renderDashboard();
    try {
      const up = state.S.engine && state.S.engine.status === 'running';
      if (up) {
        await api('POST', '/api/disconnect', {});
      } else {
        try {
          await api('POST', '/api/connect', {});
        } catch (err) {
          if (err && err.status === 409 && err.data && err.data.needsCoreSwitchConfirmation) {
            const approved = await showCoreSwitchConfirm(err.data);
            if (approved) {
              await api('POST', '/api/connect', {
                confirmCoreSwitch: true,
                targetCore: err.data.recommendedCore,
              });
            }
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.connect = false;
      syncChrome();
      renderDashboard();
      refreshAdvisor();
    }
  }

  async function runDnsLeakCheck() {
    state.busy.dns = true;
    syncChrome();
    try {
      const res = await api('GET', '/api/dns-leak');
      state.dnsLeak = res;
      if (!res.connected) toast(res.message || t('topActions.dnsSafe'), 'info');
      else if (res.leakDetected) toast(`${t('topActions.dnsLeak')}: ${res.dnsGeo || res.dnsIp}`, 'err');
      else toast(`${t('topActions.dnsSafe')} (${res.proxyCountry || ''} · ${res.proxyIp || ''})`, 'ok');
      if (state.view === 'dashboard') renderDashboard();
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.dns = false;
      syncChrome();
      refreshAdvisor();
    }
  }

  async function runAdvancedPing() {
    try {
      const res = await api('POST', '/api/ping/advanced', {});
      state.advPing = res;
      toast(`Avg: ${res.avg ?? '—'}ms · Jitter: ${res.jitter ?? '—'}ms · Loss: ${res.loss}%`, 'ok');
      if (state.view === 'dashboard') renderDashboard();
      if (state.view === 'diagnostics') renderDiagnostics();
      refreshAdvisor();
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  async function runIpCheck() {
    try {
      const res = await api('GET', '/api/ip');
      state.ipResult = res;
      toast(`${res.ip} (${res.country || res.countryCode || ''})`, 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  function openRescueModalForSelected() {
    if (!window.SayebanV34UI) return;
    const S = state.S;
    const chosenId = (state.selectedNodes.size ? Array.from(state.selectedNodes)[0] : null)
      || (S && S.selected && (S.nodes || []).some((n) => n.id === S.selected) ? S.selected : null)
      || (S && S.nodes && S.nodes[0] && S.nodes[0].id)
      || '';
    window.SayebanV34UI.openRescueModal({
      nodeId: chosenId,
      toast,
      onAction: async (act, report) => {
        try {
          const kind = act.id || act.type;
          const cleanIp = act.ip || act.value;
          const relayTarget = act.detour || act.target;
          if (kind === 'apply_clean_ip' && cleanIp) {
            await api('PUT', `/api/nodes/${encodeURIComponent(report.nodeId)}`, { host: cleanIp });
            toast(I18N.getLang() === 'en' ? `Applied Clean IP ${cleanIp}` : `آی‌پی تمیز ${cleanIp} روی سرور اعمال شد`, 'ok');
          } else if (kind === 'enable_https_unlock') {
            await api('POST', '/api/v3/https-unlock', { enabled: true });
            toast(I18N.getLang() === 'en' ? 'HTTPS Unlock enabled (Fragment + DoH)' : 'بازکردن ترافیک HTTPS فعال شد (Fragment + DoH)', 'ok');
          } else if (kind === 'enable_doh') {
            await api('POST', '/api/settings', { settings: { bootstrapDns: '1.1.1.1' } });
            await api('POST', '/api/v3/https-unlock', { enabled: true });
            toast(I18N.getLang() === 'en' ? 'Hardened DoH/Bootstrap DNS enabled' : 'DNS مقاوم (DoH / Bootstrap) فعال شد', 'ok');
          } else if (kind === 'switch_core' && act.core) {
            await api('POST', '/api/settings', { settings: { coreType: act.core } });
            toast(`${t('settings.coreType')}: ${act.core}`, 'ok');
          } else if (kind === 'chain_relay' && relayTarget) {
            const chainRes = await api('POST', '/api/v3/auto-chain', { nodeId: report.nodeId, detour: relayTarget, select: true });
            toast(
              I18N.getLang() === 'en'
                ? `Auto-Chain enabled: ${chainRes.chainPreview}`
                : `زنجیره‌سازی خودکار فعال شد: ${chainRes.chainPreview}`,
              'ok',
            );
          } else if (kind === 'scan_clean_ip') {
            openCdnScanModal(report.nodeId || null);
            return;
          } else if (kind === 'open_slipnet') {
            window.SayebanV34UI.openSlipnetModal({ toast, onImported: () => renderConfigs() });
            return;
          }
          await refreshStateQuiet();
          renderActiveView();
        } catch (err) {
          toast(err.message, 'err');
        }
      },
    });
  }

  async function refreshStateQuiet() {
    try {
      const res = await api('GET', '/api/state');
      if (res && res.state) {
        state.S = res.state;
        syncChrome();
      }
    } catch {}
  }

  function renderActiveView() {
    if (state.view === 'dashboard') renderDashboard();
    else if (state.view === 'configs') renderConfigs();
    else if (state.view === 'subscriptions') renderSubscriptions();
    else if (state.view === 'rules') renderRules();
    else if (state.view === 'diagnostics') renderDiagnostics();
    else if (state.view === 'logs') renderLogs();
    else if (state.view === 'monitor') {
      if (window.SayebanV34UI) window.SayebanV34UI.mountMonitor($('#monitor-root'), { toast });
    }
    else if (state.view === 'binaries') {
      if (window.SayebanV34UI) window.SayebanV34UI.mountBinaries($('#binaries-root'), { toast });
    }
    else if (state.view === 'extensions') renderExtensions();
    else if (state.view === 'ace') {
      if (window.SayebanAceUI) window.SayebanAceUI.mount($('#ace-root'), toast);
    }
    else if (state.view === 'settings') renderSettings();
  }

  /* --------------------------------- SSE ----------------------------------- */
  function connectSse() {
    if (state.sse) {
      try { state.sse.close(); } catch {}
      state.sse = null;
    }
    const listeners = new Map();
    const ctrl = new AbortController();
    let closed = false;
    let retryMs = 1500;
    let retryTimer = null;

    const addEventListener = (name, fn) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
    };
    const dispatch = (name, data) => {
      const fns = listeners.get(name) || [];
      for (const fn of fns) {
        try { fn({ data }); } catch {}
      }
    };

    const startStream = async () => {
      if (closed) return;
      try {
        const headers = { Accept: 'text/event-stream' };
        if (state.apiToken) headers.Authorization = `Bearer ${state.apiToken}`;
        const res = await fetch('/api/events', {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (res.status === 401 || res.status === 403) {
          closed = true;
          return;
        }
        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }
        retryMs = 1500;
        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buf = '';
        let curEvent = 'message';
        let curData = [];

        const flush = () => {
          if (curData.length) {
            dispatch(curEvent, curData.join('\n'));
          }
          curEvent = 'message';
          curData = [];
        };

        while (!closed) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            const rawLine = buf.slice(0, idx).replace(/\r$/, '');
            buf = buf.slice(idx + 1);
            if (rawLine === '') {
              flush();
            } else if (rawLine.startsWith(':')) {
              continue;
            } else if (rawLine.startsWith('event:')) {
              curEvent = rawLine.slice(6).trim() || 'message';
            } else if (rawLine.startsWith('data:')) {
              curData.push(rawLine.slice(5).replace(/^ /, ''));
            }
          }
        }
        flush();
      } catch (err) {
        if (closed || (err && err.name === 'AbortError')) return;
      }
      if (!closed) {
        retryTimer = setTimeout(startStream, retryMs);
        retryMs = Math.min(15000, Math.round(retryMs * 1.6));
      }
    };

    const es = {
      addEventListener,
      close: () => {
        closed = true;
        if (retryTimer) clearTimeout(retryTimer);
        try { ctrl.abort(); } catch {}
      },
    };
    state.sse = es;
    setTimeout(startStream, 0);
    es.addEventListener('state', (e) => {
      try {
        state.S = JSON.parse(e.data);
        syncChrome();
        if (state.view === 'dashboard') renderDashboard();
        else if (state.view === 'extensions') renderExtensions();
      } catch {}
    });
    es.addEventListener('traffic', (e) => {
      if (state.logPaused) return;
      try {
        const d = JSON.parse(e.data);
        if (state.S && state.S.engine) {
          state.S.engine.totals = { download: d.downloadTotal, upload: d.uploadTotal };
          state.S.engine.speed = d.speed;
          state.S.engine.activeCount = d.activeCount;
        }
        state.trafficHistory.push({ down: (d.speed && d.speed.down) || 0, up: (d.speed && d.speed.up) || 0 });
        if (state.trafficHistory.length > 28) state.trafficHistory.shift();
        if (state.view === 'dashboard') {
          drawTrafficChart();
        }
      } catch {}
    });
    es.addEventListener('connections', (e) => {
      if (state.logPaused) return;
      try {
        const d = JSON.parse(e.data);
        state.logs.active = d.active || [];
        renderNav();
        if (state.view === 'logs') renderLogs();
      } catch {}
    });
    es.addEventListener('history:add', (e) => {
      if (state.logPaused) return;
      try {
        const item = JSON.parse(e.data);
        state.logs.history.unshift(item);
        if (state.logs.history.length > 800) state.logs.history.length = 800;
        if (state.view === 'logs') renderLogs();
      } catch {}
    });
    es.addEventListener('job', (e) => {
      try {
        state.job = JSON.parse(e.data);
        if (state.job && state.job.running) {
          state.jobBannerDismissed = false;
          ensureJobPolling();
        }
        if (state.view === 'diagnostics') renderDiagnostics();
        if (state.view === 'configs') {
          renderConfigs();
          syncTestJobResults(state.job && state.job.running === false);
        }
        if (state.job && state.job.running === false) {
          refreshAdvisor();
        }
      } catch {}
    });
    es.addEventListener('notify', (e) => {
      try {
        const n = JSON.parse(e.data);
        toast(`${n.title}: ${n.body}`, n.level === 'warn' ? 'err' : 'info');
      } catch {}
    });
    es.addEventListener('clipboard-link', (e) => {
      try {
        const d = JSON.parse(e.data);
        const wrap = $('#toasts');
        if (!wrap || !d || !d.text) return;
        const el = document.createElement('div');
        el.className = 'toast is-ok';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '10px';
        el.innerHTML = `<span>${esc(t('settings.clipboardImportPrompt'))} (${fmtNum(d.count)})</span><button type="button" class="btn primary small" id="clip-imp-btn">${esc(t('settings.clipboardImportBtn'))}</button>`;
        wrap.appendChild(el);
        $('#clip-imp-btn', el)?.addEventListener('click', async () => {
          try {
            const res = await api('POST', '/api/import', { text: d.text });
            toast(`${fmtNum(res.added)} ${t('subs.configsCount')}`, 'ok');
            el.remove();
            renderActiveView();
          } catch (err) { toast(err.message, 'err'); }
        });
        setTimeout(() => { try { el.remove(); } catch {} }, 10000);
      } catch {}
    });
  }

  /* --------------------------------- Init ---------------------------------- */
  async function init() {
    try {
      if (localStorage.getItem('sayeban_compact') === '1') applyCompactMode(true);
    } catch {}

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const syncOfflineBanner = () => {
      const b = $('#offline-banner');
      if (b) b.hidden = navigator.onLine !== false;
    };
    syncOfflineBanner();
    window.addEventListener('online', syncOfflineBanner);
    window.addEventListener('offline', syncOfflineBanner);

    let deferredInstallPrompt = null;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
    const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    const pwaBtn = $('#pwa-install-btn');
    if (pwaBtn && !isStandalone) {
      if (isIos) pwaBtn.hidden = false;
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        pwaBtn.hidden = false;
      });
      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        pwaBtn.hidden = true;
      });
      pwaBtn.addEventListener('click', async () => {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          try { await deferredInstallPrompt.userChoice; } catch {}
          deferredInstallPrompt = null;
          pwaBtn.hidden = true;
          return;
        }
        const steps = t('mob.iosSteps');
        const mRoot = $('#modal-root');
        if (!mRoot) return;
        mRoot.hidden = false;
        mRoot.innerHTML = `
          <div class="modal-backdrop" id="ios-pwa-backdrop">
            <div class="modal-card">
              <div class="modal-head">
                <h3>${esc(t('mob.iosTitle'))}</h3>
                <button type="button" class="icon-btn" id="ios-pwa-close">✕</button>
              </div>
              <div class="modal-body" style="display:flex;flex-direction:column;gap:8px">
                ${(Array.isArray(steps) ? steps : [steps]).map((s) => `<div class="caption" style="margin:0;color:var(--text)">${esc(s)}</div>`).join('')}
              </div>
              <div class="modal-foot">
                <button type="button" class="btn primary small" id="ios-pwa-ok">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>
        `;
        const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
        $('#ios-pwa-close', mRoot)?.addEventListener('click', closeM);
        $('#ios-pwa-ok', mRoot)?.addEventListener('click', closeM);
        $('#ios-pwa-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'ios-pwa-backdrop') closeM(); });
      });
    }

    $('#lang-btn-fa')?.addEventListener('click', () => applyLanguageImmediate('fa', true));
    $('#lang-btn-en')?.addEventListener('click', () => applyLanguageImmediate('en', true));
    $('#theme-quick-btn')?.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'midnight-teal';
      const lastDark = (() => { try { return localStorage.getItem('sayeban_last_dark_theme') || 'midnight-teal'; } catch { return 'midnight-teal'; } })();
      const nextId = cur === 'daylight-crisp' ? lastDark : 'daylight-crisp';
      const presetObj = THEME_PRESETS.find((x) => x.id === nextId) || THEME_PRESETS[0];
      const base = getSavedThemePrefs() || (state.S && state.S.settings && state.S.settings.theme) || {};
      const keptSkin = base.skin || document.documentElement.getAttribute('data-skin') || 'classic';
      applyThemePrefs({ ...base, skin: keptSkin, preset: presetObj.id, accent: presetObj.accent }, true);
      if (state.view === 'settings') renderSettings();
    });
    $('#skin-quick-btn')?.addEventListener('click', () => {
      const base = getSavedThemePrefs() || (state.S && state.S.settings && state.S.settings.theme) || {};
      window.SayebanV35UI?.openSkinQuickModal?.({
        currentSkin: base.skin || document.documentElement.getAttribute('data-skin') || 'classic',
        toast,
        onSelect: (skinId) => {
          applyThemePrefs({ ...base, skin: skinId }, true);
          if (state.view === 'settings') renderSettings();
        },
      });
    });
    $('#compact-btn')?.addEventListener('click', () => {
      const next = !document.body.classList.contains('compact-sidebar');
      applyCompactMode(next);
    });
    $('#tooltip-mode-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTooltipModePopover(e.currentTarget);
    });
    $('#top-notif-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNotifPopover(e.currentTarget);
    });

    $('#sidebar-killswitch')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        await api('POST', '/api/settings', { settings: { killSwitch: !state.S.settings.killSwitch } });
        toast(`${t('killSwitch')}: ${state.S.settings.killSwitch ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sidebar-gaming')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        await api('POST', '/api/settings', { settings: { gamingMode: !state.S.settings.gamingMode } });
        toast(`${t('gamingMode')}: ${state.S.settings.gamingMode ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sidebar-blackout')?.addEventListener('click', async () => {
      if (!state.S) return;
      try {
        const res = await api('POST', '/api/blackout/toggle', { enabled: !state.S.settings.blackoutMode });
        toast(`${t('blackoutMode')}: ${res.blackoutMode ? t('active') : t('inactive')}`, 'ok');
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#sidebar-https-unlock')?.addEventListener('click', async () => {
      if (!state.S) return;
      const next = !(state.S.settings.httpsUnlock && state.S.settings.httpsUnlock.enabled);
      try {
        const res = await api('POST', '/api/v3/https-unlock', { enabled: next });
        if (res && res.state) state.S = res.state;
        syncChrome();
        toast(
          I18N.getLang() === 'en'
            ? `HTTPS Unlock (Anti-DPI): ${next ? 'ON' : 'OFF'}`
            : `بازکردن ترافیک HTTPS (Anti-DPI): ${next ? 'روشن' : 'خاموش'}`,
          'ok',
        );
        renderActiveView();
      } catch (err) { toast(err.message, 'err'); }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.v34-menu')) {
        $$('.v34-menu[open]').forEach((d) => { d.open = false; });
      }
    });

    $('#top-search-btn')?.addEventListener('click', openGlobalSearchModal);
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        openGlobalSearchModal();
        return;
      }
      // In-app fallback for configured Global Hotkeys (web preview & focused window)
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) return;
      const hk = state.S && state.S.settings && state.S.settings.globalHotkeys;
      if (!hk || hk.enabled === false || !hk.shortcuts) return;
      const mods = [];
      if (e.ctrlKey || e.metaKey) mods.push('commandorcontrol');
      if (e.altKey) mods.push('alt');
      if (e.shiftKey) mods.push('shift');
      if (!mods.length) return;
      const k = String(e.key || '');
      const kNorm = k === ' ' ? 'space' : k.replace(/^Arrow/i, '').toLowerCase();
      const sig = `${mods.join('+')}+${kNorm}`;
      const matchNorm = (acc) => String(acc || '').trim().toLowerCase()
        .replace(/cmdorctrl|ctrl|control/g, 'commandorcontrol')
        .replace(/option/g, 'alt');
      for (const [action, acc] of Object.entries(hk.shortcuts)) {
        if (!acc || matchNorm(acc) !== sig) continue;
        e.preventDefault();
        if (action === 'toggleConnect') toggleConnection();
        else if (action === 'toggleGaming') $('#sidebar-gaming')?.click();
        else if (action === 'toggleKillSwitch') $('#sidebar-killswitch')?.click();
        else if (action === 'toggleHttpsUnlock') $('#sidebar-https-unlock')?.click();
        else if (action === 'nextServer') {
          const nodes = (state.S && state.S.nodes) || [];
          if (nodes.length) {
            const idx = nodes.findIndex((n) => n.id === state.S.selected);
            const nextN = nodes[(idx + 1) % nodes.length];
            if (nextN) api('POST', '/api/select', { id: nextN.id }).then(() => { toast(`${I18N.getLang() === 'en' ? 'Server' : 'سرور فعال'}: ${nextN.name}`, 'ok'); refreshStateQuiet(); }).catch(() => {});
          }
        }
        return;
      }
    });
    $('#top-dns-btn')?.addEventListener('click', () => {
      if (window.SayebanV35UI && window.SayebanV35UI.openLeakAuditModal) {
        window.SayebanV35UI.openLeakAuditModal({
          toast,
          onResult: (dns) => { state.dnsLeak = dns; syncChrome(); if (state.view === 'dashboard') renderDashboard(); },
        });
      } else {
        runDnsLeakCheck();
      }
    });
    $('#top-ping-btn')?.addEventListener('click', runAdvancedPing);
    $('#top-ip-btn')?.addEventListener('click', runIpCheck);
    $('#top-live-btn')?.addEventListener('click', () => {
      state.logPaused = !state.logPaused;
      syncChrome();
    });
    $('#top-lock-btn')?.addEventListener('click', () => {
      state.unlocked = false;
      syncChrome();
    });
    const submitPinUnlock = async () => {
      const pin = ($('#lock-pin-input')?.value || '').trim();
      try {
        await api('POST', '/api/lock/verify', { pin });
        state.unlocked = true;
        if ($('#lock-pin-input')) $('#lock-pin-input').value = '';
        if ($('#lock-error')) $('#lock-error').textContent = '';
        syncChrome();
      } catch (err) {
        if ($('#lock-error')) $('#lock-error').textContent = err.message;
      }
    };
    $('#lock-unlock-btn')?.addEventListener('click', submitPinUnlock);
    $('#lock-pin-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPinUnlock();
    });

    $('#log-search')?.addEventListener('input', renderLogs);
    $('#log-app')?.addEventListener('change', renderLogs);
    $('#log-status')?.addEventListener('change', renderLogs);
    $('#log-route')?.addEventListener('change', renderLogs);
    $('#log-group')?.addEventListener('click', () => {
      state.logGroupByApp = !state.logGroupByApp;
      syncChrome();
      renderLogs();
    });
    $('#log-more')?.addEventListener('click', () => {
      state.logLimit += 150;
      renderLogs();
    });
    $('#log-pause')?.addEventListener('click', () => { state.logPaused = !state.logPaused; syncChrome(); });
    $('#log-clear')?.addEventListener('click', async () => {
      await api('POST', '/api/logs/clear', {});
      state.logs.history = [];
      renderLogs();
    });
    $('#log-export')?.addEventListener('click', () => {
      const rows = [['Time', 'App', 'Host', 'Port', 'Route', 'Rule', 'Bytes', 'Status']];
      for (const it of [...state.logs.active, ...state.logs.history]) {
        rows.push([it.start || '', it.process || '', it.host || '', it.port || '', (it.route && it.route.label) || '', it.rule || '', (it.download || 0) + (it.upload || 0), it.status || '']);
      }
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `sayeban-logs-${Date.now()}.csv`;
      a.click();
    });

    try {
      const stRes = await api('GET', '/api/state');
      state.S = stRes.state;
      const savedTheme = getSavedThemePrefs();
      applyThemePrefs(savedTheme || (state.S.settings && state.S.settings.theme) || {}, false);
      syncThemeAutoRotate(true);
      const savedLang = (() => { try { return localStorage.getItem('sayeban_lang'); } catch { return null; } })();
      if (savedLang && (savedLang === 'fa' || savedLang === 'en')) {
        I18N.setLang(savedLang);
      } else if (state.S.settings && state.S.settings.language) {
        I18N.setLang(state.S.settings.language);
      }
      const logsRes = await api('GET', '/api/logs?limit=250').catch(() => ({ items: [], active: [] }));
      state.logs.history = logsRes.items || [];
      state.logs.active = logsRes.active || [];
      syncChrome();
      renderActiveView();
      refreshAdvisor();
      connectSse();
      $('#brand-ver')?.addEventListener('click', openChangelogModal);
      document.addEventListener('paste', async (e) => {
        const target = e.target;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
        const text = ((e.clipboardData || window.clipboardData)?.getData('text') || '').trim();
        if (!text || text.length < 10) return;
        const looksLikeSyb = /^sayeban:\/\/pack\?/i.test(text);
        const looksLikeWgConf = /\[Interface\]/i.test(text) && /\[Peer\]/i.test(text);
        const looksLikeProxy = /(vless|vmess|trojan|ss|ssr|hysteria2|hy2|tuic|wireguard|awg|ssconf|socks5?):\/\//i.test(text);
        const looksLikeSub = /^https?:\/\/\S+$/i.test(text) && /(sub|clash|v2ray|sing|config|link|node)/i.test(text);
        const looksLikeBase64 = text.length > 48 && /^[A-Za-z0-9+/=_-]+$/.test(text.replace(/\s+/g, ''));
        if (!looksLikeSyb && !looksLikeWgConf && !looksLikeProxy && !looksLikeSub && !looksLikeBase64) return;
        e.preventDefault();
        if (looksLikeSyb && window.SayebanV33UI) {
          window.SayebanV33UI.openSayebanPackModal({
            nodes: (state.S && state.S.nodes) || [],
            initialTab: 'import',
            initialContent: text,
            toast,
            copyText,
            onChanged: (st) => { if (st) state.S = st; renderActiveView(); },
          });
          return;
        }
        try {
          if (looksLikeSub && !looksLikeProxy && !looksLikeWgConf) {
            await api('POST', '/api/subscriptions', { url: text, name: 'Clipboard Sub' });
            toast(I18N.getLang() === 'en' ? 'Subscription imported from Ctrl+V' : 'اشتراک از کلیپ‌بورد (Ctrl+V) اضافه شد', 'ok');
          } else {
            const res = await api('POST', '/api/import', { text });
            if (res.state) state.S = res.state;
            toast(I18N.getLang() === 'en' ? `Imported ${res.added || 0} config(s) via Ctrl+V` : `${fmtNum(res.added || 0)} کانفیگ با Ctrl+V خودکار اضافه شد`, res.added ? 'ok' : 'info');
          }
          renderActiveView();
        } catch (err) {
          if (looksLikeProxy || looksLikeSub) toast(err.message, 'err');
        }
      });
      document.addEventListener('keydown', async (e) => {
        if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'x') {
          e.preventDefault();
          try {
            const res = await api('POST', '/api/ops/panic', {});
            toast(res.message || 'Panic Mode', 'ok');
            renderActiveView();
          } catch (err) { toast(err.message, 'err'); }
        }
      });
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  function toggleTooltipModePopover(anchor) {
    const existing = document.getElementById('tooltip-mode-pop');
    if (existing) { existing.remove(); anchor.setAttribute('aria-expanded', 'false'); return; }
    document.getElementById('notif-pop')?.remove();
    const cur = window.SayebanTooltips ? window.SayebanTooltips.getMode() : 'full';
    const lang = I18N.getLang();
    const opts = [
      { id: 'full', label: lang === 'en' ? 'Full (all items)' : 'کامل (همه گزینه‌ها)' },
      { id: 'medium', label: lang === 'en' ? 'Medium (important only)' : 'متوسط (فقط موارد مهم)' },
      { id: 'off', label: lang === 'en' ? 'Off (disabled)' : 'غیرفعال' },
    ];
    const pop = document.createElement('div');
    pop.id = 'tooltip-mode-pop';
    pop.className = 'tooltip-mode-pop';
    pop.innerHTML = `<div class="caption" style="padding:4px 8px;font-weight:700">${esc(lang === 'en' ? 'Tooltip Mode' : 'حالت راهنمای ابزار (؟)')}</div>` +
      opts.map((o) => `<button type="button" class="tooltip-mode-opt ${cur === o.id ? 'is-active' : ''}" data-tmode="${o.id}"><span>${esc(o.label)}</span><span>${cur === o.id ? '✓' : ''}</span></button>`).join('');
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.left = `${Math.max(10, Math.min(window.innerWidth - 230, r.left))}px`;
    pop.style.bottom = `${Math.max(10, window.innerHeight - r.top + 8)}px`;
    anchor.setAttribute('aria-expanded', 'true');
    const close = () => { pop.remove(); anchor.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', onDoc); };
    const onDoc = (ev) => { if (!pop.contains(ev.target) && ev.target !== anchor) close(); };
    setTimeout(() => document.addEventListener('click', onDoc), 0);
    pop.querySelectorAll('[data-tmode]').forEach((b) => b.addEventListener('click', async () => {
      const m = b.dataset.tmode;
      if (window.SayebanTooltips) window.SayebanTooltips.setMode(m);
      syncChrome();
      try { await api('POST', '/api/settings', { settings: { tooltipMode: m } }); } catch {}
      toast(lang === 'en' ? `Tooltips: ${m}` : `حالت راهنما: ${m === 'full' ? 'کامل' : (m === 'medium' ? 'متوسط' : 'غیرفعال')}`, 'ok');
      close();
    }));
  }

  function toggleNotifPopover(anchor) {
    const existing = document.getElementById('notif-pop');
    if (existing) { existing.remove(); anchor.setAttribute('aria-expanded', 'false'); return; }
    document.getElementById('tooltip-mode-pop')?.remove();
    const lang = I18N.getLang();
    const list = (state.S && state.S.settings && state.S.settings.notifications) || [];
    const pop = document.createElement('div');
    pop.id = 'notif-pop';
    pop.className = 'notif-pop';
    pop.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:2px 4px">
        <strong style="font-size:12.5px">${esc(lang === 'en' ? 'Notifications' : 'مرکز اعلان‌ها')}</strong>
        ${list.length ? `<button type="button" class="btn ghost small" id="notif-clear-all">${esc(lang === 'en' ? 'Clear' : 'پاک‌سازی')}</button>` : ''}
      </div>
      <div class="notif-list">
        ${list.length ? list.map((n) => `
          <div class="notif-item level-${esc(n.level || 'info')}">
            <strong>${esc(n.title || '')}</strong>
            <div>${esc(n.body || '')}</div>
            <small class="ltr">${esc(n.ts ? new Date(n.ts).toLocaleString(lang === 'en' ? 'en-US' : 'fa-IR') : '')}</small>
          </div>
        `).join('') : `<div class="caption" style="padding:12px;text-align:center">${esc(lang === 'en' ? 'No alerts right now.' : 'هیچ اعلانی وجود ندارد.')}</div>`}
      </div>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = `${Math.min(window.innerHeight - 160, r.bottom + 8)}px`;
    pop.style.left = `${Math.max(10, Math.min(window.innerWidth - 332, r.left - 140))}px`;
    anchor.setAttribute('aria-expanded', 'true');
    const close = () => { pop.remove(); anchor.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', onDoc); };
    const onDoc = (ev) => { if (!pop.contains(ev.target) && ev.target !== anchor) close(); };
    setTimeout(() => document.addEventListener('click', onDoc), 0);
    pop.querySelector('#notif-clear-all')?.addEventListener('click', async () => {
      try {
        await api('POST', '/api/notifications/clear', {});
        if (state.S && state.S.settings) state.S.settings.notifications = [];
        syncChrome();
        close();
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function runMahsaNgImport(allowUnprobedFallback = false, onDone = null) {
    const lang = I18N.getLang();
    state.busy.mahsang = true;
    if (typeof onDone === 'function') onDone();
    try {
      const res = await api('POST', '/api/free/mahsang', { limit: 15, allowUnprobedFallback });
      if (res.state) state.S = res.state;
      state.harvestReport = res;
      state.lastHarvestKind = 'v2ray';
      if (res.added > 0) {
        toast(lang === 'en' ? `Added ${res.added} healthy MahsaNG configs` : `${fmtNum(res.added)} کانفیگ سالم از MahsaNG در دسته اختصاصی اضافه شد`, 'ok');
      } else {
        toast(res.hint || (lang === 'en' ? '0 reachable MahsaNG configs found — try unprobed import or WARP.' : 'سرور سالمی از MahsaNG در تست مستقیم یافت نشد — می‌توانید از WARP یا افزودن بدون تست استفاده کنید.'), 'info');
      }
      if (state.view === 'configs') renderConfigs();
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      state.busy.mahsang = false;
      if (typeof onDone === 'function') onDone();
    }
  }

  async function runGoogleAiCheck(nodeId) {
    const lang = I18N.getLang();
    state.busy.googleCheck = true;
    if (state.view === 'configs') renderConfigs();
    const SERVICE_FALLBACK = {
      google: { fa: 'گوگل (Google 204)', en: 'Google (204)', host: 'www.google.com' },
      gemini: { fa: 'جمینای (Gemini)', en: 'Gemini', host: 'gemini.google.com' },
      openai: { fa: 'ChatGPT / OpenAI', en: 'ChatGPT / OpenAI', host: 'chatgpt.com' },
      claude: { fa: 'Claude AI', en: 'Claude AI', host: 'claude.ai' },
      youtube: { fa: 'یوتیوب (YouTube)', en: 'YouTube', host: 'www.youtube.com' },
    };
    try {
      const res = await api('POST', '/api/nodes/check-google', { nodeId });
      const rows = (res.results || []).map((r) => {
        const fb = SERVICE_FALLBACK[r.id] || {};
        const svcName = lang === 'en'
          ? (r.serviceEn || fb.en || r.host || r.id || 'Service')
          : (r.serviceFa || fb.fa || r.host || r.id || 'سرویس');
        const hostLabel = r.host || fb.host || '';
        const statusText = lang === 'en'
          ? (r.stateLabelEn || (r.ok ? 'Reachable' : (r.state || 'Error')))
          : (r.stateLabelFa || (r.ok ? 'قابل دسترسی' : (r.state || 'خطا')));
        const badgeCls = r.ok ? 'ok' : ((r.state === 'timeout' || r.state === 'captcha') ? 'warn' : 'bad');
        const codeTag = r.status ? `HTTP ${r.status}` : (r.state || '');
        return `
        <div class="gc-result-row">
          <div class="gc-service-info">
            <strong class="gc-service-name">${esc(svcName)}</strong>
            ${hostLabel ? `<small class="caption ltr">${esc(hostLabel)}${codeTag ? ` · ${esc(codeTag)}` : ''}</small>` : ''}
          </div>
          <div class="gc-service-meta">
            <span class="caption ltr">${r.ms != null ? `${fmtNum(r.ms)} ms` : '—'}</span>
            <span class="google-badge ${badgeCls}">${esc(statusText)}</span>
          </div>
        </div>`;
      }).join('');
      const mRoot = $('#modal-root');
      if (mRoot) {
        mRoot.hidden = false;
        mRoot.innerHTML = `
          <div class="modal-backdrop" id="gc-backdrop">
            <div class="modal-card" style="max-width:540px">
              <div class="modal-head">
                <h3>${esc(lang === 'en' ? 'Google / Gemini 403 Check' : 'نتیجه تست دسترسی گوگل و جمینای (403)')}</h3>
                <button type="button" class="icon-btn" id="gc-close">✕</button>
              </div>
              <div class="modal-body">
                <p style="margin-top:0">${esc(lang === 'en' ? res.summaryEn : res.summaryFa)}</p>
                <div class="caption" style="margin-bottom:10px">${esc(res.viaProxy ? (lang === 'en' ? 'Checked via active VPN proxy.' : 'تست از طریق پروکسی فعال VPN انجام شد.') : (lang === 'en' ? 'Checked directly (VPN not connected).' : 'VPN متصل نیست — تست به‌صورت مستقیم انجام شد.'))}</div>
                <div class="gc-result-list">${rows}</div>
              </div>
              <div class="modal-foot"><button type="button" class="btn primary small" id="gc-ok">${esc(t('common.close'))}</button></div>
            </div>
          </div>`;
        const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
        $('#gc-close', mRoot)?.addEventListener('click', closeM);
        $('#gc-ok', mRoot)?.addEventListener('click', closeM);
        $('#gc-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'gc-backdrop') closeM(); });
      }
      toast(lang === 'en' ? res.summaryEn : res.summaryFa, res.verdict === 'ok' ? 'ok' : 'info');
    } catch (err) { toast(err.message, 'err'); }
    finally {
      state.busy.googleCheck = false;
      if (state.view === 'configs') renderConfigs();
    }
  }

  function openNpvModal() {
    const mRoot = $('#modal-root');
    if (!mRoot) return;
    const lang = I18N.getLang();
    mRoot.hidden = false;
    mRoot.innerHTML = `
      <div class="modal-backdrop" id="npv-backdrop">
        <div class="modal-card" style="max-width:580px">
          <div class="modal-head">
            <h3>${esc(lang === 'en' ? 'NapsternetV (.npv / .npvt / .npvs) Converter' : 'تبدیل و رمزگشایی فایل‌های NapsternetV (.npv / .npvt / .npvs)')}</h3>
            <button type="button" class="icon-btn" id="npv-close">✕</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
            <div class="catalog-card">
              <strong>${esc(lang === 'en' ? 'Import & Decode (.npv / .npvt / .npvs)' : 'ورود و رمزگشایی فایل یا متن NPV')}</strong>
              <input type="file" id="npv-file" accept=".npv,.npvt,.npvs,.txt,.json">
              <textarea class="input ltr" id="npv-text" rows="4" placeholder="npvt://... or JSON / Base64 / URI"></textarea>
              <input type="password" class="input ltr" id="npv-imp-pass" placeholder="${esc(lang === 'en' ? 'Passphrase (for encrypted .npvs)' : 'رمز عبور (برای فایل‌های .npvs رمزنگاری‌شده)')}">
              <button type="button" class="btn primary small" id="npv-imp-btn">${esc(lang === 'en' ? 'Decode & Import' : 'رمزگشایی و افزودن به سرورها')}</button>
            </div>
            <div class="catalog-card">
              <strong>${esc(lang === 'en' ? 'Export Current Configs' : 'تبدیل و خروجی سرورهای فعلی')}</strong>
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
                <select class="input" id="npv-exp-fmt" style="width:auto">
                  <option value="npvt">.npvt (Base64 URI)</option>
                  <option value="npv">.npv (JSON)</option>
                  <option value="npvs">.npvs (AES-256 Encrypted Vault)</option>
                </select>
                <input type="password" class="input ltr" id="npv-exp-pass" style="flex:1;min-width:150px" placeholder="${esc(lang === 'en' ? 'Optional vault password' : 'رمز اختیاری برای .npvs')}">
                <button type="button" class="btn ghost small" id="npv-exp-btn">${esc(lang === 'en' ? 'Download File' : 'دانلود فایل')}</button>
              </div>
            </div>
          </div>
          <div class="modal-foot"><button type="button" class="btn ghost small" id="npv-ok">${esc(t('common.close'))}</button></div>
        </div>
      </div>`;
    const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    $('#npv-close', mRoot)?.addEventListener('click', closeM);
    $('#npv-ok', mRoot)?.addEventListener('click', closeM);
    $('#npv-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'npv-backdrop') closeM(); });
    let pickedName = '';
    $('#npv-file', mRoot)?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      pickedName = f.name;
      $('#npv-text', mRoot).value = await f.text();
    });
    $('#npv-imp-btn', mRoot)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/npv/import', {
          content: $('#npv-text', mRoot)?.value || '',
          filename: pickedName,
          passphrase: $('#npv-imp-pass', mRoot)?.value || '',
        });
        if (res.state) state.S = res.state;
        toast(lang === 'en' ? `Imported ${res.added} config(s) (${res.decodedMethod})` : `${fmtNum(res.added)} کانفیگ وارد شد (${res.decodedMethod})`, res.added ? 'ok' : 'info');
        if (state.view === 'configs') renderConfigs();
        closeM();
      } catch (err) { toast(err.message, 'err'); }
    });
    $('#npv-exp-btn', mRoot)?.addEventListener('click', async () => {
      try {
        const res = await api('POST', '/api/npv/export', {
          format: $('#npv-exp-fmt', mRoot)?.value || 'npvt',
          passphrase: $('#npv-exp-pass', mRoot)?.value || '',
        });
        const blob = new Blob([res.content || ''], { type: res.mime || 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = res.filename || 'sayeban-export.npvt';
        a.click();
        toast(`${res.filename} (${fmtNum(res.count || 0)})`, 'ok');
      } catch (err) { toast(err.message, 'err'); }
    });
  }

  async function openChangelogModal() {
    if (window.SayebanV34UI && typeof window.SayebanV34UI.openProChangelog === 'function') {
      return window.SayebanV34UI.openProChangelog({ toast });
    }
    const mRoot = $('#modal-root');
    if (!mRoot) return;
    const lang = I18N.getLang();
    mRoot.hidden = false;
    mRoot.innerHTML = `<div class="modal-backdrop"><div class="modal-card"><div class="modal-body">${esc(lang === 'en' ? 'Loading changelog...' : 'در حال دریافت تاریخچه تغییرات...')}</div></div></div>`;
    try {
      const res = await api('GET', '/api/changelog');
      const entries = res.entries || [];
      let catFilter = 'all';
      let query = '';
      const parseItem = (txt) => {
        const s = String(txt || '');
        const m = s.match(/^\[(feat|theme|fix)\]\s*/i);
        if (m) return { cat: m[1].toLowerCase(), text: s.slice(m[0].length) };
        return { cat: 'feat', text: s };
      };
      const catLabel = (c) => (lang === 'en'
        ? (c === 'feat' ? 'NEW' : (c === 'theme' ? 'UI' : 'FIX'))
        : (c === 'feat' ? 'ویژگی' : (c === 'theme' ? 'ظاهر' : 'رفع باگ')));
      const render = () => {
        const q = query.trim().toLowerCase();
        const bodyHtml = entries.map((en) => {
          const rawItems = (lang === 'en' ? (en.changesEn || en.itemsEn || en.changesFa || en.itemsFa) : (en.changesFa || en.itemsFa)) || [];
          const items = rawItems.map(parseItem).filter((it) => (catFilter === 'all' || it.cat === catFilter) && (!q || it.text.toLowerCase().includes(q) || String(en.version).includes(q)));
          if (!items.length && (q || catFilter !== 'all')) return '';
          return `
            <article class="changelog-entry">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
                <strong class="ltr">v${esc(en.version)} — ${esc(lang === 'en' ? (en.titleEn || en.titleFa) : en.titleFa)}</strong>
                <span class="nav-badge ltr">${esc(en.date || '')}</span>
              </div>
              <ul style="margin:0;padding-${lang === 'en' ? 'left' : 'right'}:4px;list-style:none;display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--text-dim)">
                ${items.map((it) => `<li><span class="cl-cat-badge ${it.cat}">${esc(catLabel(it.cat))}</span>${esc(it.text)}</li>`).join('')}
              </ul>
            </article>`;
        }).filter(Boolean).join('') || `<div class="caption" style="text-align:center;padding:18px">${esc(lang === 'en' ? 'No matching changelog entries.' : 'موردی مطابق فیلتر پیدا نشد.')}</div>`;

        mRoot.innerHTML = `
          <div class="modal-backdrop" id="cl-backdrop">
            <div class="modal-card" style="max-width:740px">
              <div class="modal-head">
                <h3>${esc(lang === 'en' ? `Changelog — Sayeban v${res.version || '3.2.0'}` : `تاریخچه تغییرات — سایه‌بان v${res.version || '3.2.0'}`)}</h3>
                <button type="button" class="icon-btn" id="cl-close">✕</button>
              </div>
              <div class="modal-body" style="max-height:68vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px">
                <div class="cl-toolbar">
                  <input type="search" class="input" id="cl-search" value="${esc(query)}" style="flex:1;min-width:180px" placeholder="${esc(lang === 'en' ? 'Search changes...' : 'جست‌وجو در تغییرات...')}">
                  <div class="seg-pill-row">
                    ${['all', 'feat', 'theme', 'fix'].map((c) => `<button type="button" class="seg-pill-btn ${catFilter === c ? 'is-active' : ''}" data-cl-cat="${c}">${esc(c === 'all' ? (lang === 'en' ? 'All' : 'همه') : catLabel(c))}</button>`).join('')}
                  </div>
                </div>
                ${bodyHtml}
              </div>
              <div class="modal-foot">
                <button type="button" class="btn primary small" id="cl-ok">${esc(t('common.close'))}</button>
              </div>
            </div>
          </div>`;
        const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
        $('#cl-close', mRoot)?.addEventListener('click', closeM);
        $('#cl-ok', mRoot)?.addEventListener('click', closeM);
        $('#cl-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'cl-backdrop') closeM(); });
        $('#cl-search', mRoot)?.addEventListener('input', (e) => { query = e.target.value; render(); const el = $('#cl-search', mRoot); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
        $$('[data-cl-cat]', mRoot).forEach((b) => b.addEventListener('click', () => { catFilter = b.dataset.clCat; render(); }));
      };
      render();
    } catch (err) {
      mRoot.hidden = true;
      mRoot.innerHTML = '';
      toast(err.message, 'err');
    }
  }

  async function openPsiphonCountryModal() {
    const mRoot = $('#modal-root');
    if (!mRoot) return;
    const lang = I18N.getLang();
    let countries = [];
    let selected = (state.S && state.S.settings && state.S.settings.psiphon && state.S.settings.psiphon.region) || '';
    let pingMap = new Map();
    let recCode = '';
    let query = '';
    let testing = false;

    let binExists = true;
    mRoot.hidden = false;
    mRoot.innerHTML = `<div class="modal-backdrop" id="psi-backdrop"><div class="modal-card" style="max-width:480px"><div class="modal-body">${esc(lang === 'en' ? 'Loading Psiphon countries...' : 'در حال دریافت فهرست کشورهای سایفون...')}</div></div></div>`;

    const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    const render = () => {
      const q = query.trim().toLowerCase();
      const filtered = countries.filter((c) => {
        if (!q) return true;
        return String(c.code || '').toLowerCase().includes(q)
          || String(c.nameFa || '').toLowerCase().includes(q)
          || String(c.nameEn || '').toLowerCase().includes(q);
      });
      const ordered = filtered.slice().sort((a, b) => {
        if (!a.code) return -1;
        if (!b.code) return 1;
        const pa = pingMap.get(a.code);
        const pb = pingMap.get(b.code);
        if (pa && pb) {
          if (pa.ok !== pb.ok) return pa.ok ? -1 : 1;
          if (pa.ms != null && pb.ms != null) return pa.ms - pb.ms;
        }
        return 0;
      });
      mRoot.hidden = false;
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="psi-backdrop">
          <div class="modal-card" style="max-width:720px">
            <div class="modal-head">
              <h3>${esc(lang === 'en' ? 'Select Psiphon Exit Country' : 'انتخاب کشور خروجی سایفون (Psiphon)')}</h3>
              <button type="button" class="icon-btn" id="psi-modal-close">✕</button>
            </div>
            <div class="modal-body" style="display:flex;flex-direction:column;gap:12px">
              ${!binExists ? `
                <div class="v3-callout is-warn" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                  <span>${esc(lang === 'en' ? 'psiphon-tunnel-core binary is not installed yet. Country selection works, but connecting requires installing it.' : 'باینری psiphon-tunnel-core نصب نیست. انتخاب کشور ذخیره می‌شود اما برای اتصال واقعی ابتدا باید نصب شود.')}</span>
                  <button type="button" class="btn primary small" id="psi-install-inline">${esc(lang === 'en' ? 'Install Psiphon' : 'دانلود داخلی Psiphon')}</button>
                </div>
              ` : ''}
              <div class="psi-toolbar">
                <input type="search" class="input" id="psi-country-search" value="${esc(query)}" placeholder="${esc(lang === 'en' ? 'Search country or code...' : 'جست‌وجوی نام کشور یا کد (مثلاً آلمان، DE)...')}">
                <button type="button" class="btn primary small" id="psi-rec-btn" ${testing ? 'disabled' : ''}>
                  ${ICONS.zap} ${esc(testing ? (lang === 'en' ? 'Testing...' : 'در حال تست همه...') : (lang === 'en' ? 'Test All & Recommend' : 'تست همه و پیشنهاد بهترین'))}
                </button>
                <button type="button" class="btn ghost small" id="psi-real-test" ${testing ? 'disabled' : ''} data-tip="${esc(lang === 'en' ? 'Tests top countries through temporary isolated Psiphon tunnel instances (falls back to TCP-443 if binary is missing)' : 'تست واقعی از طریق تونل ایزوله سایفون (در صورت نبود باینری، تست جایگزین TCP انجام می‌شود)')}">
                  ${ICONS.shield} ${esc(lang === 'en' ? 'Real Tunnel Test' : 'تست واقعی تونل سایفون')}
                </button>
              </div>
              ${recCode ? `<div class="caption" style="margin:0;color:var(--teal)"><strong>${esc(lang === 'en' ? `Recommended: ${recCode}` : `بهترین کشور پیشنهادی بر اساس تأخیر واقعی شبکه: ${recCode}`)}</strong></div>` : `<div class="caption" style="margin:0">${esc(lang === 'en' ? 'Pick a country below or test latency to regional anchors to get an automatic recommendation.' : 'کشور دلخواه را انتخاب کنید یا دکمه «تست همه و پیشنهاد بهترین» را بزنید تا سریع‌ترین کشور بر اساس تأخیر واقعی پیشنهاد شود.')}</div>`}
              <div class="country-grid">
                ${ordered.map((c) => {
                  const pr = c.code ? pingMap.get(c.code) : null;
                  const isAct = selected === c.code;
                  const isRec = recCode && recCode === c.code;
                  return `
                    <button type="button" class="country-tile ${isAct ? 'is-active' : ''} ${isRec ? 'is-rec' : ''}" data-pick-psi="${esc(c.code)}">
                      ${c.code ? flagImg(c.code.toLowerCase(), 22) : ICONS.globe}
                      <span class="country-tile-copy">
                        <strong>${esc(lang === 'en' ? c.nameEn : c.nameFa)}${isRec ? ' ★' : ''}</strong>
                        <small class="ltr">${esc(c.code || 'AUTO')}${pr ? (pr.ok ? ` · ${pr.ms}ms${pr.realTunnel ? ' (tunnel)' : ''}` : ' · timeout') : ''}</small>
                      </span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn ghost small" id="psi-modal-ok">${esc(t('common.close'))}</button>
            </div>
          </div>
        </div>
      `;
      $('#psi-modal-close', mRoot)?.addEventListener('click', closeM);
      $('#psi-modal-ok', mRoot)?.addEventListener('click', closeM);
      $('#psi-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'psi-backdrop') closeM(); });
      $('#psi-install-inline', mRoot)?.addEventListener('click', () => { closeM(); installSidecarBinary('psiphon'); });
      $('#psi-country-search', mRoot)?.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        query = e.target.value;
        render();
        const el = $('#psi-country-search', mRoot);
        if (el) { el.focus(); if (typeof pos === 'number') el.setSelectionRange(pos, pos); }
      });
      const runPsiRecommend = async (realTunnel) => {
        testing = true;
        render();
        try {
          const rec = await api('POST', '/api/sidecars/psiphon/recommend', { realTunnel });
          pingMap = new Map((rec.results || []).map((r) => [r.code, r]));
          recCode = rec.recommended ? rec.recommended.code : '';
          if (rec.fallbackNotice) toast(rec.fallbackNotice, 'info');
          toast(recCode
            ? (lang === 'en' ? `Best region: ${recCode} (${rec.recommended.ms}ms · ${rec.probeType})` : `بهترین کشور پیشنهادی: ${rec.recommended.nameFa} (${rec.recommended.ms}ms)`)
            : (lang === 'en' ? 'No regional endpoint responded' : 'هیچ‌یک از نقاط مرجع پاسخ ندادند'),
          recCode ? 'ok' : 'info');
        } catch (err) { toast(err.message, 'err'); }
        finally { testing = false; render(); }
      };
      $('#psi-rec-btn', mRoot)?.addEventListener('click', () => runPsiRecommend(false));
      $('#psi-real-test', mRoot)?.addEventListener('click', () => runPsiRecommend(true));
      $$('[data-pick-psi]', mRoot).forEach((btn) => {
        btn.addEventListener('click', async () => {
          const code = btn.dataset.pickPsi || '';
          try {
            const res = await api('POST', '/api/sidecars/psiphon/region', { region: code });
            if (res.state) state.S = res.state;
            toast(code ? (lang === 'en' ? `Psiphon region set to ${code}` : `کشور خروجی سایفون روی ${code} تنظیم شد`) : (lang === 'en' ? 'Psiphon region set to Auto' : 'کشور خروجی سایفون روی حالت خودکار تنظیم شد'), 'ok');
            closeM();
            renderExtensions();
          } catch (err) { toast(err.message, 'err'); }
        });
      });
    };

    try {
      const res = await api('GET', '/api/sidecars/psiphon/countries');
      countries = res.countries || [];
      selected = res.selected || selected;
      binExists = res.binaryExists !== false;
      render();
    } catch (err) {
      closeM();
      toast(err.message, 'err');
    }
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
    return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
  }

  function generateRandomTheme(mood = 'all', showToast = true) {
    const lang = I18N.getLang();
    const pool = THEME_PRESETS.filter((p) => {
      if (mood === 'dark') return !p.light;
      if (mood === 'light') return Boolean(p.light);
      return true;
    });
    const base = pool[Math.floor(Math.random() * pool.length)] || THEME_PRESETS[0];
    const hue = Math.floor(Math.random() * 360);
    const sat = base.light ? (65 + Math.floor(Math.random() * 25)) : (70 + Math.floor(Math.random() * 25));
    const lig = base.light ? (34 + Math.floor(Math.random() * 14)) : (54 + Math.floor(Math.random() * 16));
    const accent = hslToHex(hue, sat, lig);
    const surfaces = ['glass', 'solid', 'bordered', 'flat'];
    const bgFxs = ['subtle', 'grid', 'aurora', 'none'];
    const radii = ['sharp', 'balanced', 'soft'];
    const densities = ['compact', 'normal', 'spacious'];
    const sidebars = ['dock', 'floating', 'minimal'];
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const prefs = {
      preset: base.id,
      accent,
      surface: pick(surfaces),
      bgFx: pick(bgFxs),
      radius: pick(radii),
      density: pick(densities),
      sidebar: pick(sidebars),
      fontScale: (getSavedThemePrefs() || {}).fontScale || 'normal',
      skin: (getSavedThemePrefs() || {}).skin || document.documentElement.getAttribute('data-skin') || 'classic',
    };
    applyThemePrefs(prefs, true);
    const name = `${base.labelEn.split(' ')[0]}-${hue}`;
    if (showToast) {
      toast(lang === 'en' ? `Random theme: ${base.labelEn} (${accent})` : `تم رندوم اعمال شد: ${base.labelFa} (${accent})`, 'ok');
    }
    return { prefs, name, base };
  }

  function syncThemeAutoRotate(isLaunch = false) {
    if (state.themeRotateTimer) {
      clearInterval(state.themeRotateTimer);
      state.themeRotateTimer = null;
    }
    let val = 'off';
    try { val = localStorage.getItem('sayeban_theme_autorotate') || 'off'; } catch {}
    if (val === 'launch') {
      if (isLaunch) generateRandomTheme('all', false);
      return;
    }
    const mins = Number(val);
    if (Number.isFinite(mins) && mins >= 1) {
      state.themeRotateTimer = setInterval(() => {
        generateRandomTheme('all', false);
        if (state.view === 'settings' && state.settingsTab === 'themes') renderSettings();
      }, mins * 60 * 1000);
    }
  }

  function openGlobalSearchModal() {
    const mRoot = $('#modal-root');
    if (!mRoot) return;
    const lang = I18N.getLang();
    const index = [
      { fa: 'داشبورد هوشمند و اتصال سریع', en: 'Smart Dashboard & Connect', view: 'dashboard', sel: '#hero-power-btn', tagFa: 'صفحه', tagEn: 'View', kw: 'home connect start power radar core' },
      { fa: 'سرورها و کانفیگ‌ها', en: 'Servers & Configs', view: 'configs', sel: '#cfg-new-btn', tagFa: 'صفحه', tagEn: 'View', kw: 'nodes vless vmess trojan hysteria ping offline' },
      { fa: 'اشتراک‌ها و لینک Subscription', en: 'Subscriptions', view: 'subscriptions', sel: null, tagFa: 'صفحه', tagEn: 'View', kw: 'sub update quota' },
      { fa: 'قوانین مسیریابی و Split-DNS', en: 'Routing Rules & Split-DNS', view: 'rules', sel: '#sdns-enabled', tagFa: 'صفحه', tagEn: 'View', kw: 'iran ads direct proxy block app dns' },
      { fa: 'آزمایشگاه عیب‌یابی و تست سرعت', en: 'Diagnostics & Pro Lab', view: 'diagnostics', sel: null, tagFa: 'صفحه', tagEn: 'View', kw: 'dpi cidr jitter ssh asn load balance chain' },
      { fa: 'گزارش زنده اتصالات و لاگ', en: 'Live Logs & Connections', view: 'logs', sel: '#log-search', tagFa: 'صفحه', tagEn: 'View', kw: 'traffic csv app' },
      { fa: 'هوشمند ACE و اتصال خودکار (AutoPilot)', en: 'ACE AutoPilot & Intelligence', view: 'ace', sel: null, tagFa: 'ACE', tagEn: 'ACE', kw: 'autopilot blackbox doctor security verify traffic' },
      { fa: 'مرکز رایگان، V2Ray و SOCKS5', en: 'Free Hub, V2Ray & SOCKS5', view: 'extensions', extTab: 'free', sel: '#ext-magic-free', tagFa: 'ابزارها', tagEn: 'Tools', kw: 'free harvest proxy gfw catalog' },
      { fa: 'رله‌های VPNGate و OpenVPN', en: 'VPNGate Relays & OpenVPN', view: 'extensions', extTab: 'free', sel: '#vpngate-fetch-btn', tagFa: 'ابزارها', tagEn: 'Tools', kw: 'ovpn vpngate 502' },
      { fa: 'کانفیگ بهینه یوتیوب و گوگل (ضد DPI)', en: 'YouTube & Google Fast Preset', view: 'extensions', extTab: 'free', sel: '#yt-preset-btn', tagFa: 'ابزارها', tagEn: 'Tools', kw: 'youtube google dpi fragment greentunnel' },
      { fa: 'سرور ابری رایگان (Cloudflare / Deno / HF)', en: 'Free Cloud Worker Builder', view: 'extensions', extTab: 'free', sel: '#ext-worker-section', tagFa: 'ابزارها', tagEn: 'Tools', kw: 'cloudflare worker deno huggingface' },
      { fa: 'Aether (MASQUE / WARP / Gool) و Firefox VPN (Arman)', en: 'Aether (MASQUE/Gool) & Firefox VPN (Arman)', view: 'extensions', extTab: 'configless', sel: '#ext-configless-host', tagFa: 'بدون کانفیگ', tagEn: 'Config-Free', kw: 'aether masque gool ironclad firefox mozilla arman fastly' },
      { fa: 'Cloudflare WARP و WARP-in-WARP', en: 'Cloudflare WARP & Chaining', view: 'extensions', extTab: 'warp_tor', sel: '#warp-enable', tagFa: 'وارپ/تور', tagEn: 'WARP/Tor', kw: 'warp wireguard amnezia plus endpoint' },
      { fa: 'شبکه Tor و پل‌های Snowflake/Meek', en: 'Built-in Tor & Bridges', view: 'extensions', extTab: 'warp_tor', sel: '#tor-start-btn', tagFa: 'وارپ/تور', tagEn: 'WARP/Tor', kw: 'tor obfs4 snowflake bridge onion' },
      { fa: 'سایفون (Psiphon) و انتخاب کشور', en: 'Psiphon & Country Picker', view: 'extensions', extTab: 'sidecars', sel: '#psi-country-btn', tagFa: 'سایدکار', tagEn: 'Sidecar', kw: 'psiphon region country ping' },
      { fa: 'تونل DNSTT، I2P و ICMP', en: 'DNSTT, I2P & ICMP Tunnels', view: 'extensions', extTab: 'sidecars', sel: '#dnstt-res', tagFa: 'سایدکار', tagEn: 'Sidecar', kw: 'dns tunnel dnstt i2p icmp relay bore cloudflared' },
      { fa: 'Domain Fronting و اسکنر CDN', en: 'Domain Fronting Scanner', view: 'extensions', extTab: 'sidecars', sel: '#front-scan-btn', tagFa: 'سایدکار', tagEn: 'Sidecar', kw: 'fronting cdn sni' },
      { fa: 'قفل امنیتی برنامه (PIN Lock)', en: 'App PIN Security Lock', view: 'extensions', extTab: 'security', sel: '#lock-set-btn', tagFa: 'امنیت', tagEn: 'Security', kw: 'pin password lock' },
      { fa: 'مخفی‌سازی کانفیگ در تصویر (Steganography)', en: 'Config Steganography (PNG/JSON)', view: 'extensions', extTab: 'security', sel: '#stego-enc-png', tagFa: 'امنیت', tagEn: 'Security', kw: 'stego hide png image' },
      { fa: 'نویز ترافیک (Chaffing) و بقا خودکار', en: 'Traffic Chaffing & Autopilot', view: 'extensions', extTab: 'security', sel: '#chaff-burst-btn', tagFa: 'امنیت', tagEn: 'Security', kw: 'chaff noise stealth survival' },
      { fa: 'اشتراک مهمان، P2P، تلگرام و QR موبایل', en: 'Guest Share, P2P, Telegram & Mobile QR', view: 'extensions', extTab: 'share', sel: '#guest-create', tagFa: 'اشتراک', tagEn: 'Share', kw: 'guest lan p2p friend pack telegram mobile qr' },
      { fa: 'تم‌ها و شخصی‌سازی ظاهر (۲۰ تم)', en: 'Themes & Appearance (20 Presets)', view: 'settings', setTab: 'themes', sel: '#set-theme-accent', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'theme color glass dark light oled' },
      { fa: 'ساخت تم رندوم و چرخش خودکار', en: 'Random & Auto-Rotate Theme Generator', view: 'settings', setTab: 'themes', sel: '#theme-rand-btn', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'random auto rotate palette generator' },
      { fa: 'انتخاب هسته (sing-box / Xray / Mihomo / Hy2 / GoST)', en: 'Core Engine Selection (5 Cores)', view: 'settings', setTab: 'core', sel: '#set-core-type', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'core sing-box xray mihomo hysteria gost port dns lan' },
      { fa: 'ضدسانسور، Fragment، Mux و Failover', en: 'Anti-DPI Fragment, Mux & Failover', view: 'settings', setTab: 'advanced', sel: '#set-frag', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'fragment mux dns leak failover circuit breaker gaming blackout' },
      { fa: 'پروفایل‌های آماده و اتوماسیون', en: 'Network Presets & Automation Rules', view: 'settings', setTab: 'presets', sel: '#auto-rule-add', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'preset profile automation time wifi' },
      { fa: 'پشتیبان‌گیری رمزنگاری‌شده (Backup/Restore)', en: 'Encrypted Backup & Restore', view: 'settings', setTab: 'backup', sel: '#bak-export', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'backup export import json restore' },
      { fa: 'گزارش مصرف ترافیک (روزانه / ماهانه)', en: 'Usage Report (Daily / Monthly)', view: 'settings', setTab: 'backup', sel: '#usage-refresh-btn', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'usage bandwidth stats report' },
      { fa: 'ریست قوانین GFW و بازنشانی تنظیمات', en: 'Reset GFW Rules & Factory Reset', view: 'settings', setTab: 'backup', sel: '#set-reset-gfw', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'reset gfw factory recovery fix' },
      { fa: 'بررسی آپدیت و تاریخچه تغییرات (Changelog)', en: 'Check for Update & Changelog', action: 'changelog', tagFa: 'اکشن', tagEn: 'Action', kw: 'update version changelog release' },
      { fa: 'کلیدهای میانبر سراسری ویندوز', en: 'Global Keyboard Shortcuts', view: 'settings', setTab: 'backup', sel: '#set-open-hotkeys', tagFa: 'تنظیمات', tagEn: 'Settings', kw: 'hotkey shortcut keyboard global' },
      { fa: 'بررسی یک‌کلیکی نشت IPv6، DNS و WebRTC', en: '1-Click IPv6, DNS & WebRTC Leak Check', view: 'settings', setTab: 'backup', sel: '#set-open-leak-audit', tagFa: 'امنیت', tagEn: 'Security', kw: 'leak ipv6 dns webrtc country check' },
      { fa: 'باز کردن انتخاب کشور سایفون (مودال)', en: 'Open Psiphon Country Picker Modal', action: 'psiphon', tagFa: 'اکشن', tagEn: 'Action', kw: 'psiphon country modal' },
      { fa: 'ساخت یک تم تصادفی همین الان', en: 'Generate Random Theme Now', action: 'random-theme', tagFa: 'اکشن', tagEn: 'Action', kw: 'random theme surprise' },
    ];

    let query = '';
    let activeIdx = 0;
    const closeM = () => { mRoot.hidden = true; mRoot.innerHTML = ''; };
    const getFiltered = () => {
      const q = query.trim().toLowerCase();
      if (!q) return index;
      return index.filter((it) => `${it.fa} ${it.en} ${it.kw || ''} ${it.tagFa} ${it.tagEn}`.toLowerCase().includes(q));
    };
    const executeItem = (it) => {
      closeM();
      if (!it) return;
      if (it.action === 'changelog') return openChangelogModal();
      if (it.action === 'psiphon') return openPsiphonCountryModal();
      if (it.action === 'random-theme') {
        generateRandomTheme('all', true);
        if (state.view === 'settings') renderSettings();
        return;
      }
      if (it.extTab) state.extTab = it.extTab;
      if (it.setTab) state.settingsTab = it.setTab;
      switchView(it.view);
      if (it.sel) {
        setTimeout(() => {
          const el = $(it.sel);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const targetCard = el.closest('.card') || el;
            targetCard.classList.add('search-highlight');
            setTimeout(() => targetCard.classList.remove('search-highlight'), 2600);
          }
        }, 90);
      }
    };
    const renderModal = () => {
      const list = getFiltered();
      if (activeIdx >= list.length) activeIdx = 0;
      mRoot.hidden = false;
      mRoot.innerHTML = `
        <div class="modal-backdrop" id="gs-backdrop">
          <div class="modal-card gsearch-card" role="dialog" aria-modal="true" aria-label="${esc(lang === 'en' ? 'Global Search' : 'جست‌وجوی سراسری')}">
            <div class="gsearch-input-wrap">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
              <input type="search" id="gs-input" value="${esc(query)}" placeholder="${esc(lang === 'en' ? 'Search tools, WARP, Tor, themes, reset, settings...' : 'جست‌وجوی ابزار، وارپ، تور، سایفون، تم، ریست GFW...')}" autocomplete="off">
              <button type="button" class="icon-btn" id="gs-close" aria-label="${esc(t('common.close'))}">✕</button>
            </div>
            <div class="gsearch-results" id="gs-results">
              ${list.length ? list.map((it, i) => `
                <button type="button" class="gsearch-item ${i === activeIdx ? 'is-selected' : ''}" data-gs-idx="${i}">
                  <span class="gsearch-item-main">
                    <strong>${esc(lang === 'en' ? it.en : it.fa)}</strong>
                    <small>${esc(lang === 'en' ? it.fa : it.en)}</small>
                  </span>
                  <span class="gsearch-tag">${esc(lang === 'en' ? it.tagEn : it.tagFa)}</span>
                </button>
              `).join('') : `<div class="caption" style="text-align:center;padding:18px">${esc(lang === 'en' ? 'No matching tools or settings found.' : 'ابزار یا تنظیمی با این عبارت پیدا نشد.')}</div>`}
            </div>
          </div>
        </div>`;
      const input = $('#gs-input', mRoot);
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
        input.addEventListener('input', (e) => { query = e.target.value; activeIdx = 0; renderModal(); });
        input.addEventListener('keydown', (e) => {
          const cur = getFiltered();
          if (e.key === 'Escape') { e.preventDefault(); closeM(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = cur.length ? (activeIdx + 1) % cur.length : 0; renderModal(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = cur.length ? (activeIdx - 1 + cur.length) % cur.length : 0; renderModal(); }
          else if (e.key === 'Enter' && cur[activeIdx]) { e.preventDefault(); executeItem(cur[activeIdx]); }
        });
      }
      $('#gs-close', mRoot)?.addEventListener('click', closeM);
      $('#gs-backdrop', mRoot)?.addEventListener('click', (ev) => { if (ev.target && ev.target.id === 'gs-backdrop') closeM(); });
      $$('[data-gs-idx]', mRoot).forEach((btn) => {
        btn.addEventListener('click', () => executeItem(getFiltered()[Number(btn.dataset.gsIdx)]));
      });
    };
    renderModal();
  }

  init();
})();