
/**
 * FREE GAMES & UNITY ASSETS
 * GOOGLE APPS SCRIPT — FULL CODE
 *
 * Đã sửa:
 * - installHourlyTrigger
 * - installWeeklyDigestTrigger
 *
 * Giữ nguyên Script Properties:
 * - BRIDGE_SECRET
 * - WORKER_URL
 *
 * Các tab:
 * - OFFERS
 * - SUBSCRIBERS
 * - LOGS
 * - SCAN_STATE
 * - DELIVERY_LOG
 * - PAGE_POSTS
 * - WEEKLY_DIGEST
 */

const FG = {
  OFFERS: 'OFFERS',
  USERS: 'SUBSCRIBERS',
  LOGS: 'LOGS',
  STATE: 'SCAN_STATE',
  DELIVERIES: 'DELIVERY_LOG',
  POSTS: 'PAGE_POSTS',
  DIGEST: 'WEEKLY_DIGEST',

  SOURCES: [
    'STEAM_FTK',
    'EPIC',
    'GOG',
    'ITCH',
    'UNITY'
  ],

  PREFS: [
    'STEAM',
    'EPIC',
    'GOG',
    'ITCH',
    'UNITY'
  ],

  OFFER_HEAD: [
    'ID',
    'Nguồn',
    'Tên',
    'Link nhận',
    'Loại',
    'Giá gốc',
    'Giá hiện tại',
    'Mã giảm',
    'Hạn (UTC)',
    'Phát hiện (UTC)',
    'Lần thấy cuối (UTC)',
    'Trạng thái',
    'Nguồn tham khảo',
    'Ảnh',
    'Xác minh (UTC)',
    'Mức xác minh',
    'Được thông báo',
    'Ghi chú'
  ],

  USER_HEAD: [
    'PSID',
    'Đăng ký',
    'Loại theo dõi',
    'Tin nhắn cuối (ms)',
    'Cập nhật UTC',
    'Mã sự kiện cuối'
  ],

  DELIVERY_HEAD: [
    'Khóa',
    'ID ưu đãi',
    'PSID',
    'Trạng thái',
    'Số lần thử',
    'Thời điểm cuối',
    'Thông tin lỗi'
  ],

  POST_HEAD: [
    'Khóa',
    'ID ưu đãi',
    'Trạng thái',
    'Số lần thử',
    'Lần thử cuối',
    'Facebook Post ID',
    'Lỗi',
    'Đã cập nhật hết hạn',
    'Lần thử cập nhật hết hạn'
  ],

  MAX_DELIVERIES: 60,
  MAX_PAGE_POSTS: 5,
  MAX_OFFERS_API: 100
};


// ============================================
// 01. KHỞI TẠO GOOGLE SHEETS
// ============================================

function setupSystem() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error(
      'Hãy mở Apps Script từ bảng tính hiện tại.'
    );
  }

  fgSheet_(
    ss,
    FG.OFFERS,
    FG.OFFER_HEAD
  );

  fgSheet_(
    ss,
    FG.USERS,
    FG.USER_HEAD
  ).getRange('A:A').setNumberFormat('@');

  fgSheet_(
    ss,
    FG.LOGS,
    [
      'Thời gian UTC',
      'Mức',
      'Nguồn',
      'Nội dung'
    ]
  );

  fgSheet_(
    ss,
    FG.STATE,
    [
      'Nguồn',
      'Có dữ liệu nền',
      'Quét thành công gần nhất'
    ]
  );

  fgSheet_(
    ss,
    FG.DELIVERIES,
    FG.DELIVERY_HEAD
  ).getRange('C:C').setNumberFormat('@');

  fgSheet_(
    ss,
    FG.POSTS,
    FG.POST_HEAD
  );

  fgSheet_(
    ss,
    FG.DIGEST,
    [
      'Tuần',
      'Trạng thái',
      'Lần chạy',
      'Post ID/Lỗi'
    ]
  );

  console.log(
    'Đã thiết lập các tab. Script Properties được giữ nguyên.'
  );
}


function fgSheet_(ss, name, headers) {
  let sh =
    ss.getSheetByName(name) ||
    ss.insertSheet(name);

  if (
    sh.getMaxColumns() <
    headers.length
  ) {
    sh.insertColumnsAfter(
      sh.getMaxColumns(),
      headers.length - sh.getMaxColumns()
    );
  }

  sh.getRange(
    1,
    1,
    1,
    headers.length
  )
    .setValues([headers])
    .setBackground('#12243E')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');

  sh.setFrozenRows(1);

  return sh;
}


function fg_(name) {
  return SpreadsheetApp
    .getActiveSpreadsheet()
    .getSheetByName(name);
}


function fgNow_() {
  return new Date().toISOString();
}


function fgMs_(value) {
  if (!value) return 0;

  const ms = new Date(value).getTime();

  return Number.isFinite(ms)
    ? ms
    : 0;
}


function fgIso_(value) {
  const ms = fgMs_(value);

  return ms
    ? new Date(ms).toISOString()
    : '';
}


function fgJson_(data) {
  return ContentService
    .createTextOutput(
      JSON.stringify(data)
    )
    .setMimeType(
      ContentService.MimeType.JSON
    );
}


function fgLog_(level, source, message) {
  const text = String(message).slice(
    0,
    500
  );

  const sh = fg_(FG.LOGS);

  if (sh) {
    sh.appendRow([
      fgNow_(),
      level,
      source,
      text
    ]);
  }

  console.log(
    '[' + level + ']' +
    '[' + source + '] ' +
    text
  );
}


function fgEqual_(a, b) {
  if (a.length !== b.length) {
    return false;
  }

  let diff = 0;

  for (
    let i = 0;
    i < a.length;
    i++
  ) {
    diff |=
      a.charCodeAt(i) ^
      b.charCodeAt(i);
  }

  return diff === 0;
}


function fgTrue_(value) {
  return (
    value === true ||
    String(value).toLowerCase() === 'true'
  );
}


function fgPrefs_(value) {
  const items = String(value || '')
    .toUpperCase()
    .split(',')
    .map(s => s.trim());

  return items.includes('ALL')
    ? FG.PREFS.slice()
    : FG.PREFS.filter(
        s => items.includes(s)
      );
}


function fgPrefText_(value) {
  const items = fgPrefs_(value);

  return items.length === FG.PREFS.length
    ? 'ALL'
    : items.join(',');
}


function fgSubscription_(row) {
  const items = fgPrefs_(row[2]);

  return {
    enabled:
      fgTrue_(row[1]) &&
      items.length > 0,

    preferences: items,

    preference:
      items.length === FG.PREFS.length
        ? 'ALL'
        : items.join(','),

    lastInbound: Number(
      row[3] || 0
    )
  };
}


// ============================================
// 02. QUẢN LÝ NGƯỜI THEO DÕI
// ============================================

function fgFindUser_(psid) {
  const sh = fg_(FG.USERS);
  const last = sh.getLastRow();

  if (last < 2) {
    return {
      sheet: sh,
      rowNumber: 0,
      data: [
        psid,
        false,
        '',
        0,
        '',
        ''
      ]
    };
  }

  const rows = sh.getRange(
    2,
    1,
    last - 1,
    6
  ).getValues();

  const index = rows.findIndex(
    row => String(row[0]) === psid
  );

  return {
    sheet: sh,

    rowNumber:
      index < 0
        ? 0
        : index + 2,

    data:
      index < 0
        ? [
            psid,
            false,
            '',
            0,
            '',
            ''
          ]
        : rows[index]
  };
}


function fgChangeUser_(
  psid,
  mode,
  source,
  eventId
) {
  const found = fgFindUser_(psid);

  const oldRow = found.data.slice();

  const prev = fgSubscription_(
    oldRow
  );

  if (
    eventId &&
    String(oldRow[5] || '') === eventId
  ) {
    return {
      subscription: prev,
      duplicate: true,
      unchanged: true
    };
  }

  let chosen = new Set(
    prev.preferences
  );

  if (
    mode === 'ALL' ||
    (
      mode === 'SUBSCRIBE' &&
      source === 'ALL'
    )
  ) {
    chosen = new Set(
      FG.PREFS
    );

  } else if (
    mode === 'SUBSCRIBE'
  ) {
    chosen = new Set(
      fgPrefs_(source)
    );

  } else if (
    mode === 'STOP' ||
    mode === 'UNSUBSCRIBE'
  ) {
    chosen = new Set();

  } else if (
    mode === 'TOGGLE'
  ) {
    if (chosen.has(source)) {
      chosen.delete(source);
    } else {
      chosen.add(source);
    }
  }

  const selected = FG.PREFS.filter(
    sourceName => chosen.has(sourceName)
  );

  const enabled =
    selected.length > 0;

  const preference =
    selected.length === FG.PREFS.length
      ? 'ALL'
      : selected.join(',');

  const unchanged =
    prev.enabled === enabled &&
    prev.preferences.join(',') ===
      selected.join(',');

  const row = [
    psid,
    enabled,
    preference,
    Date.now(),
    fgNow_(),
    eventId || String(oldRow[5] || '')
  ];

  if (found.rowNumber) {
    found.sheet.getRange(
      found.rowNumber,
      1,
      1,
      6
    ).setValues([row]);

  } else {
    const target =
      found.sheet.getLastRow() + 1;

    found.sheet.getRange(
      target,
      1,
      1,
      6
    ).setNumberFormat('@');

    found.sheet.getRange(
      target,
      1,
      1,
      6
    ).setValues([row]);
  }

  return {
    subscription: fgSubscription_(row),
    duplicate: false,
    unchanged
  };
}


// ============================================
// 03. PUBLIC API
// ============================================

function doGet(e) {
  try {
    const params =
      (e && e.parameter) || {};

    if (
      params.action === 'health'
    ) {
      return fgJson_({
        ok: true,
        service:
          'Free Games & Unity Assets',
        time: fgNow_()
      });
    }

    if (
      params.action &&
      params.action !== 'offers'
    ) {
      return fgJson_({
        ok: false,
        error: 'Unknown action'
      });
    }

    const source = String(
      params.source || 'ALL'
    ).toUpperCase();

    if (
      ![
        'ALL',
        'GAMES',
        ...FG.PREFS
      ].includes(source)
    ) {
      return fgJson_({
        ok: false,
        error: 'Invalid filter'
      });
    }

    const limit = Math.min(
      FG.MAX_OFFERS_API,
      Math.max(
        1,
        parseInt(
          params.limit,
          10
        ) || 40
      )
    );

    return fgJson_({
      ok: true,
      offers: fgActive_(
        source,
        limit
      ),
      updatedAt: fgNow_()
    });

  } catch (err) {
    console.error(err);

    return fgJson_({
      ok: false,
      error:
        'Offers temporarily unavailable'
    });
  }
}


// ============================================
// 04. PRIVATE API
// ============================================

function doPost(e) {
  try {
    const data = JSON.parse(
      (
        e &&
        e.postData &&
        e.postData.contents
      ) || '{}'
    );

    const secret = PropertiesService
      .getScriptProperties()
      .getProperty(
        'BRIDGE_SECRET'
      );

    if (
      !secret ||
      !fgEqual_(
        String(data.secret || ''),
        secret
      )
    ) {
      return fgJson_({
        ok: false,
        error: 'Unauthorized'
      });
    }

    if (data.action !== 'touch') {
      return fgJson_({
        ok: false,
        error: 'Unknown action'
      });
    }

    const psid = String(
      data.psid || ''
    );

    if (
      !/^\d{5,30}$/.test(psid)
    ) {
      return fgJson_({
        ok: false,
        error: 'Invalid PSID'
      });
    }

    const mode = String(
      data.mode || 'TOUCH'
    ).toUpperCase();

    if (
      ![
        'TOUCH',
        'TOGGLE',
        'ALL',
        'STOP',
        'SUBSCRIBE',
        'UNSUBSCRIBE'
      ].includes(mode)
    ) {
      return fgJson_({
        ok: false,
        error: 'Invalid mode'
      });
    }

    const source = String(
      data.preference || 'ALL'
    ).toUpperCase();

    if (
      mode === 'TOGGLE' &&
      !FG.PREFS.includes(source)
    ) {
      return fgJson_({
        ok: false,
        error: 'Invalid source'
      });
    }

    const eventId = String(
      data.eventId || ''
    ).slice(0, 180);

    const lock =
      LockService.getScriptLock();

    lock.waitLock(20000);

    try {
      return fgJson_({
        ok: true,

        ...fgChangeUser_(
          psid,
          mode,
          source,
          eventId
        )
      });

    } finally {
      lock.releaseLock();
    }

  } catch (err) {
    console.error(err);

    return fgJson_({
      ok: false,
      error:
        'Unable to save preferences'
    });
  }
}


// ============================================
// 05. XÁC MINH LINK CHÍNH THỨC
// ============================================

function fgAllowed_(offer) {
  const url = String(
    offer.url || ''
  );

  const source = String(
    offer.source || ''
  );

  if (source === 'STEAM_FTK') {
    return /^https:\/\/store\.steampowered\.com\/app\/\d+(?:[\/?#]|$)/i
      .test(url);
  }

  if (source === 'EPIC') {
    return /^https:\/\/store\.epicgames\.com\/[-a-z]+\/p\/[-a-z0-9]+(?:[\/?#]|$)/i
      .test(url);
  }

  if (source === 'GOG') {
    return /^https:\/\/(?:www\.)?gog\.com\/(?:[a-z]{2}\/)?game\/[-a-z0-9]+(?:[\/?#]|$)/i
      .test(url);
  }

  if (source === 'ITCH') {
    return /^https:\/\/[-a-z0-9]+\.itch\.io\/[-a-z0-9_]+(?:[\/?#]|$)/i
      .test(url);
  }

  if (source === 'UNITY') {
    return /^https:\/\/(?:assetstore|marketplace)\.unity\.com\/(?:packages\/|publisher-sale)/i
      .test(url);
  }

  return false;
}


function fgMatch_(
  source,
  category
) {
  return (
    category === 'ALL' ||

    (
      category === 'GAMES' &&
      source !== 'UNITY'
    ) ||

    (
      category === 'STEAM' &&
      source === 'STEAM_FTK'
    ) ||

    source === category
  );
}


function fgOfferFromRow_(row) {
  return {
    id: String(row[0]),
    source: String(row[1]),
    title: String(row[2]),
    url: String(row[3]),
    kind: String(row[4] || ''),
    oldPrice: String(row[5] || ''),
    price: String(row[6] || ''),
    coupon: String(row[7] || ''),
    endsAt: fgIso_(row[8]),
    firstSeen: fgIso_(row[9]),
    image: String(row[13] || ''),
    verifiedAt: fgIso_(row[14]),
    confidence: String(
      row[15] || 'REVIEW'
    )
  };
}


function fgActive_(
  category,
  limit
) {
  const sh = fg_(FG.OFFERS);

  if (
    !sh ||
    sh.getLastRow() < 2
  ) {
    return [];
  }

  return sh.getRange(
    2,
    1,
    sh.getLastRow() - 1,
    FG.OFFER_HEAD.length
  )
    .getValues()

    .filter(row =>
      row[11] === 'ACTIVE' &&

      fgAllowed_({
        source: row[1],
        url: row[3]
      }) &&

      (
        !fgMs_(row[8]) ||
        fgMs_(row[8]) > Date.now()
      ) &&

      fgMatch_(
        String(row[1]),
        category
      )
    )

    .sort(
      (a, b) =>
        fgMs_(b[9]) -
        fgMs_(a[9])
    )

    .slice(0, limit)

    .map(fgOfferFromRow_);
}


function fgOfferRow_(
  offer,
  firstSeen
) {
  return [
    offer.id,
    offer.source,
    offer.title,
    offer.url,
    offer.kind || '',
    offer.oldPrice || '',
    offer.price || 'Miễn phí',
    offer.coupon || '',
    offer.endsAt || '',
    firstSeen,
    fgNow_(),
    'ACTIVE',
    offer.credit || '',
    offer.image || '',
    offer.verifiedAt || fgNow_(),
    offer.confidence || 'REVIEW',
    false,
    offer.note || ''
  ];
}


// ============================================
// 06. HTTP
// ============================================

function fgHTTP_(url, allow404) {
  const result = UrlFetchApp.fetch(
    url,
    {
      muteHttpExceptions: true,
      followRedirects: true,

      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; FreeGamesAssets/3.0)',

        'Accept':
          'application/json,application/rss+xml,text/html,*/*',

        'Accept-Language':
          'en-US,en;q=0.9'
      }
    }
  );

  const status =
    result.getResponseCode();

  if (
    status === 404 &&
    allow404
  ) {
    return {
      status: 404,
      body: ''
    };
  }

  if (
    status < 200 ||
    status >= 300
  ) {
    throw new Error(
      'HTTP ' +
      status +
      ' ' +
      url.split('?')[0]
    );
  }

  return {
    status,
    body: result.getContentText()
  };
}


function fgText_(html) {
  return String(html || '')
    .replace(
      /<script\b[^>]*>[\s\S]*?<\/script>/gi,
      ' '
    )
    .replace(
      /<style\b[^>]*>[\s\S]*?<\/style>/gi,
      ' '
    )
    .replace(
      /<[^>]+>/g,
      ' '
    )
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}


// ============================================
// 07. STEAM FREE TO KEEP
// ============================================

function fgScanSteam_() {
  const candidates = new Map();
  let readable = 0;

  const urls = [
    'https://store.steampowered.com/search/results/?specials=1&maxprice=free&hidef2p=1&category1=998&json=1&count=100&cc=vn&l=english',

    'https://store.steampowered.com/search/results/?specials=1&maxprice=free&hidef2p=1&category1=998&infinite=1&json=1&count=100&cc=us&l=english'
  ];

  for (const url of urls) {
    try {
      const raw = fgHTTP_(
        url
      ).body;

      let html = '';

      try {
        const data = JSON.parse(
          raw
        );

        if (
          typeof data.results_html ===
          'string'
        ) {
          html = data.results_html;

        } else if (
          Number(data.total_count) === 0
        ) {
          readable++;
          continue;

        } else {
          throw new Error(
            'Unsupported Steam search response'
          );
        }

      } catch (err) {
        if (
          /search_result_row/i.test(raw)
        ) {
          html = raw;
        } else {
          throw err;
        }
      }

      readable++;

      const cards = html.match(
        /<a\b(?=[^>]*search_result_row)[^>]*>[\s\S]*?<\/a>/gi
      ) || [];

      for (const card of cards) {
        const discount = fgText_(
          (
            card.match(
              /discount_pct[^>]*>([\s\S]*?)<\//i
            ) || []
          )[1] || ''
        );

        if (
          !/-\s*100\s*%/.test(discount)
        ) {
          continue;
        }

        const id = (
          card.match(
            /data-ds-appid=["'](\d+)/i
          ) ||

          card.match(
            /\/app\/(\d+)/i
          ) ||

          []
        )[1];

        if (id) {
          candidates.set(
            id,
            {
              id,
              endsAt: ''
            }
          );
        }
      }

    } catch (err) {
      fgLog_(
        'WARN',
        'STEAM_FTK',
        err.message
      );
    }
  }

  try {
    const result = JSON.parse(
      fgHTTP_(
        'https://store.steampowered.com/api/featuredcategories/?cc=vn&l=english'
      ).body
    );

    if (
      !Array.isArray(
        result?.specials?.items
      )
    ) {
      throw new Error(
        'Missing specials.items'
      );
    }

    readable++;

    for (
      const item of result.specials.items
    ) {
      if (
        Number(
          item.discount_percent
        ) !== 100 ||

        Number(
          item.original_price
        ) <= 0 ||

        Number(
          item.final_price
        ) !== 0
      ) {
        continue;
      }

      const id = String(
        item.id ||
        item.appid ||
        ''
      );

      if (
        !/^\d+$/.test(id)
      ) {
        continue;
      }

      candidates.set(
        id,
        {
          id,

          endsAt:
            item.discount_expiration
              ? new Date(
                  Number(
                    item.discount_expiration
                  ) * 1000
                ).toISOString()
              : ''
        }
      );
    }

  } catch (err) {
    fgLog_(
      'WARN',
      'STEAM_FTK',
      'Featured: ' + err.message
    );
  }

  if (!readable) {
    throw new Error(
      'Steam không trả về dữ liệu được hỗ trợ.'
    );
  }

  const offers = [];
  let detailsRead = 0;

  for (
    const candidate of Array.from(
      candidates.values()
    ).slice(0, 30)
  ) {
    try {
      const result = JSON.parse(
        fgHTTP_(
          'https://store.steampowered.com/api/appdetails?appids=' +
          candidate.id +
          '&cc=vn&l=english'
        ).body
      )[candidate.id];

      if (
        !result?.success ||
        !result.data
      ) {
        continue;
      }

      detailsRead++;

      const game = result.data;

      if (
        game.type !== 'game'
      ) {
        continue;
      }

      const price =
        game.price_overview || {};

      const fullDiscount =
        Number(price.initial) > 0 &&
        Number(price.final) === 0 &&
        Number(
          price.discount_percent
        ) === 100;

      const freePackage = (
        game.package_groups || []
      ).some(
        group => (
          group.subs || []
        ).some(
          sub =>
            /free.to.keep|limited free promotional/i
              .test(
                sub.option_text || ''
              ) &&

            (
              sub.is_free_license === true ||
              sub.is_free_license === 1
            )
        )
      );

      if (
        !fullDiscount &&
        !freePackage
      ) {
        continue;
      }

      offers.push({
        id: 'S:' + candidate.id,

        source: 'STEAM_FTK',

        title: game.name,

        url:
          'https://store.steampowered.com/app/' +
          candidate.id +
          '/',

        kind: 'Steam Free to Keep',

        price: 'Miễn phí',

        oldPrice:
          price.initial_formatted || '',

        endsAt: candidate.endsAt,

        image:
          game.header_image || '',

        confidence:
          freePackage
            ? 'HIGH'
            : 'REVIEW',

        note:
          freePackage
            ? 'Có gói tặng miễn phí có thời hạn'
            : 'Giảm 100%, chưa xác minh hình thức giữ vĩnh viễn',

        credit: 'Steam Store'
      });

    } catch (err) {
      fgLog_(
        'WARN',
        'STEAM_FTK',

        'App ' +
        candidate.id +
        ': ' +
        err.message
      );
    }
  }

  if (
    candidates.size &&
    detailsRead === 0
  ) {
    throw new Error(
      'Không kiểm tra được appdetails của Steam.'
    );
  }

  return offers;
}


// ============================================
// 08. EPIC GAMES STORE
// ============================================

function fgScanEpic_() {
  const response = JSON.parse(
    fgHTTP_(
      'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=VN&allowCountries=VN'
    ).body
  );

  const games =
    response?.data?.Catalog
      ?.searchStore?.elements;

  if (!Array.isArray(games)) {
    throw new Error(
      'Epic API thay đổi cấu trúc.'
    );
  }

  const offers = [];

  for (const game of games) {
    if (
      game.offerType &&
      game.offerType !== 'BASE_GAME'
    ) {
      continue;
    }

    const promos = (
      game.promotions
        ?.promotionalOffers || []
    ).flatMap(
      x => x.promotionalOffers || []
    );

    const promo = promos.find(
      x =>
        Number(
          x.discountSetting
            ?.discountPercentage
        ) === 0 &&

        fgMs_(x.startDate) <= Date.now() &&

        fgMs_(x.endDate) > Date.now()
    );

    if (!promo) continue;

    const price =
      game.price?.totalPrice || {};

    if (
      !(
        Number(
          price.originalPrice
        ) > 0 &&

        Number(
          price.discountPrice
        ) === 0
      )
    ) {
      continue;
    }

    const mappings =
      game.catalogNs?.mappings ||
      game.offerMappings ||
      [];

    const slug = String(
      mappings[0]?.pageSlug ||
      game.productSlug ||
      game.urlSlug ||
      ''
    )
      .split('/')
      .filter(Boolean)
      .pop();

    if (
      !/^[a-z0-9-]+$/i.test(
        slug || ''
      )
    ) {
      continue;
    }

    const img = (
      game.keyImages || []
    ).find(
      x =>
        /OfferImageWide|DieselStoreFrontWide|Thumbnail/i
          .test(x.type || '')
    );

    offers.push({
      id:
        'E:' +
        String(game.id || slug) +
        ':' +
        String(promo.startDate)
          .slice(0, 10),

      source: 'EPIC',

      title: String(
        game.title || slug
      ),

      url:
        'https://store.epicgames.com/en-US/p/' +
        slug,

      kind: 'Epic Free to Keep',

      price: 'Miễn phí',

      endsAt:
        fgIso_(promo.endDate),

      image: img?.url || '',

      confidence: 'HIGH',

      credit:
        'Epic Games Store'
    });
  }

  return offers;
}


// ============================================
// 09. GOG
// ============================================

function fgScanGog_() {
  const res = fgHTTP_(
    'https://www.gog.com/giveaway/api/get',
    true
  );

  if (
    res.status === 404
  ) {
    return [];
  }

  const root = JSON.parse(
    res.body
  );

  if (
    !root ||
    root.active === false ||
    root.available === false ||
    root.hasEnded === true
  ) {
    return [];
  }

  const item =
    root.giveaway || root;

  const title = String(
    item.title ||
    item.name ||
    item.game?.title ||
    item.product?.title ||
    ''
  ).trim();

  if (!title) {
    throw new Error(
      'GOG chưa trả tên giveaway.'
    );
  }

  const slug = String(
    item.slug ||
    item.game?.slug ||
    item.product?.slug ||
    ''
  );

  const direct = String(
    item.url ||
    item.link ||
    ''
  );

  const url =
    /^https:\/\/(?:www\.)?gog\.com\/(?:[a-z]{2}\/)?game\/[-a-z0-9]+/i
      .test(direct)

      ? direct

      : slug
        ? 'https://www.gog.com/en/game/' +
          slug
        : '';

  if (
    !url ||
    !fgAllowed_({
      source: 'GOG',
      url
    })
  ) {
    throw new Error(
      'GOG chưa cung cấp link game xác minh được.'
    );
  }

  const endsAt = fgIso_(
    item.endDate ||
    item.end_date ||
    item.endsAt ||
    item.expirationDate ||
    ''
  );

  if (
    endsAt &&
    fgMs_(endsAt) <= Date.now()
  ) {
    return [];
  }

  return [
    {
      id:
        'G:' +
        String(item.id || slug) +
        ':' +
        String(
          endsAt ||
          fgNow_().slice(0, 10)
        ).slice(0, 10),

      source: 'GOG',

      title,

      url,

      kind: 'GOG Giveaway',

      price: 'Miễn phí',

      endsAt,

      confidence:
        endsAt
          ? 'HIGH'
          : 'REVIEW',

      credit: 'GOG'
    }
  ];
}


// ============================================
// 10. ITCH.IO
// ============================================

function fgScanItch_() {
  const raw = fgHTTP_(
    'https://itch.io/games/newest/on-sale.xml'
  ).body;

  const root = XmlService
    .parse(raw)
    .getRootElement();

  const channel = root.getChild(
    'channel'
  );

  if (!channel) {
    throw new Error(
      'RSS itch.io không có channel.'
    );
  }

  const offers = [];

  for (
    const item of channel.getChildren(
      'item'
    )
  ) {
    const titleRaw = String(
      item.getChildText(
        'title'
      ) || ''
    );

    if (
      !/\[100\s*%\s*off\]/i
        .test(titleRaw) ||

      !/\[(?:\$|€|£)?0(?:[.,]00)?\]/i
        .test(titleRaw)
    ) {
      continue;
    }

    const url = String(
      item.getChildText(
        'link'
      ) || ''
    ).trim();

    if (
      !fgAllowed_({
        source: 'ITCH',
        url
      })
    ) {
      continue;
    }

    const title = titleRaw
      .replace(
        /\s*\[[^\]]+\]/g,
        ''
      )
      .trim();

    if (!title) continue;

    offers.push({
      id:
        'I:' +
        url.toLowerCase()
          .replace(/[?#].*$/, ''),

      source: 'ITCH',

      title,

      url,

      kind: 'itch.io giảm 100%',

      price: 'Miễn phí',

      confidence: 'REVIEW',

      note:
        'RSS chưa xác minh được thời hạn kết thúc.',

      credit: 'itch.io'
    });
  }

  return offers;
}


// ============================================
// 11. UNITY ASSET STORE
// ============================================

function fgPacificISO_(match) {
  const raw = new Date(
    match[1] +
    ' 12:00:00 GMT'
  );

  if (
    Number.isNaN(
      raw.getTime()
    )
  ) {
    return '';
  }

  const year =
    raw.getUTCFullYear();

  const month =
    raw.getUTCMonth();

  const day =
    raw.getUTCDate();

  const hour =
    Number(match[2]) % 12 +

    (
      match[4].toLowerCase() === 'pm'
        ? 12
        : 0
    );

  const zone = Utilities.formatDate(
    new Date(
      Date.UTC(
        year,
        month,
        day,
        12
      )
    ),

    'America/Los_Angeles',

    'Z'
  );

  const offset =
    (
      zone[0] === '-'
        ? -1
        : 1
    ) *

    (
      Number(
        zone.slice(1, 3)
      ) * 60 +

      Number(
        zone.slice(3, 5)
      )
    );

  return new Date(
    Date.UTC(
      year,
      month,
      day,
      hour,
      Number(match[3])
    ) -

    offset * 60000
  ).toISOString();
}


function fgScanUnity_() {
  const url =
    'https://assetstore.unity.com/publisher-sale';

  const html = fgHTTP_(
    url
  ).body;

  const text = fgText_(
    html
  );

  const match = text.match(
    /Publisher asset giveaway\s+(.{2,160}?)\s+Add this week['’]s featured asset to your cart, then enter the coupon code\s+([A-Z0-9_-]{4,40})\s+at checkout/i
  );

  if (!match) {
    throw new Error(
      'Không tìm thấy tên và mã Unity Giveaway.'
    );
  }

  const title =
    match[1].trim();

  const coupon =
    match[2].trim();

  const expiry = text.match(
    /promotion end(?:s)?\s+([A-Za-z]+ \d{1,2}, \d{4})\s+at\s+(\d{1,2}):(\d{2})(am|pm)\s+PT/i
  );

  const endsAt = expiry
    ? fgPacificISO_(expiry)
    : '';

  if (
    endsAt &&
    fgMs_(endsAt) <= Date.now()
  ) {
    return [];
  }

  return [
    {
      id:
        'U:' +
        coupon +
        ':' +
        title.toLowerCase()
          .replace(/\s+/g, '-'),

      source: 'UNITY',

      title,

      url,

      kind:
        'Unity Publisher Giveaway (nhập mã khi thanh toán)',

      price:
        'Miễn phí với mã',

      coupon,

      endsAt,

      confidence:
        endsAt
          ? 'HIGH'
          : 'REVIEW',

      credit:
        'Unity Asset Store'
    }
  ];
}


// ============================================
// 12. QUÉT VÀ LƯU DỮ LIỆU
// ============================================

function runScan() {
  const lock =
    LockService.getScriptLock();

  if (!lock.tryLock(5000)) {
    return;
  }

  try {
    setupSystem();

    const offerSheet =
      fg_(FG.OFFERS);

    const stateSheet =
      fg_(FG.STATE);

    const existing =
      offerSheet.getLastRow() > 1

        ? offerSheet.getRange(
            2,
            1,
            offerSheet.getLastRow() - 1,
            FG.OFFER_HEAD.length
          ).getValues()

        : [];

    const all = existing.map(
      row => row.slice()
    );

    const index = new Map(
      all.map(
        (row, i) => [
          String(row[0]),
          i
        ]
      )
    );

    const oldStates =
      stateSheet.getLastRow() > 1

        ? stateSheet.getRange(
            2,
            1,
            stateSheet.getLastRow() - 1,
            3
          ).getValues()

        : [];

    const baseline = new Set(
      oldStates
        .filter(
          row => fgTrue_(row[1])
        )
        .map(
          row => String(row[0])
        )
    );

    const scanners = [
      [
        'STEAM_FTK',
        fgScanSteam_
      ],

      [
        'EPIC',
        fgScanEpic_
      ],

      [
        'GOG',
        fgScanGog_
      ],

      [
        'ITCH',
        fgScanItch_
      ],

      [
        'UNITY',
        fgScanUnity_
      ]
    ];

    const succeeded = new Set();
    const newIds = new Set();
    const now = fgNow_();

    for (const row of all) {
      if (
        !fgAllowed_({
          source: row[1],
          url: row[3]
        })
      ) {
        row[11] = 'EXCLUDED';
      }
    }

    for (
      const [source, scan] of scanners
    ) {
      try {
        const found = scan();

        if (!Array.isArray(found)) {
          throw new Error(
            'Invalid scanner response'
          );
        }

        succeeded.add(source);

        for (const offer of found) {
          if (
            offer.source !== source ||

            !offer.id ||

            !offer.title ||

            !fgAllowed_(offer) ||

            (
              fgMs_(offer.endsAt) &&
              fgMs_(offer.endsAt) <= Date.now()
            )
          ) {
            continue;
          }

          const previousIndex =
            index.get(
              String(offer.id)
            );

          if (
            previousIndex === undefined
          ) {
            const row = fgOfferRow_(
              offer,
              now
            );

            row[16] =
              baseline.has(source) &&
              offer.confidence === 'HIGH';

            all.push(row);

            index.set(
              String(offer.id),
              all.length - 1
            );

            if (row[16]) {
              newIds.add(
                String(offer.id)
              );
            }

          } else {
            const previous =
              all[previousIndex];

            const restored =
              previous[11] === 'EXPIRED' ||

              (
                fgIso_(previous[8]) &&

                fgIso_(previous[8]) !==
                  String(
                    offer.endsAt || ''
                  )
              );

            const row = fgOfferRow_(
              offer,

              restored
                ? now
                : (
                    fgIso_(
                      previous[9]
                    ) || now
                  )
            );

            row[16] =
              fgTrue_(previous[16]) ||

              (
                baseline.has(source) &&
                restored &&
                offer.confidence === 'HIGH'
              );

            all[previousIndex] = row;

            if (
              restored &&
              row[16]
            ) {
              newIds.add(
                String(offer.id)
              );
            }
          }
        }

        baseline.add(source);

        fgLog_(
          'INFO',

          source,

          'Quét ' +
          found.length +
          ' ưu đãi; ' +

          found.filter(
            o => o.confidence === 'HIGH'
          ).length +

          ' mức xác minh cao'
        );

      } catch (err) {
        fgLog_(
          'ERROR',

          source,

          err.message ||
          String(err)
        );
      }
    }

    for (const row of all) {
      if (
        row[11] === 'EXCLUDED'
      ) {
        continue;
      }

      const expired =
        fgMs_(row[8]) &&
        fgMs_(row[8]) <= Date.now();

      const missing =
        succeeded.has(
          String(row[1])
        ) &&

        fgMs_(row[10]) &&

        Date.now() - fgMs_(row[10]) >
          30 * 3600000;

      if (
        expired ||
        missing
      ) {
        row[11] = 'EXPIRED';
      }
    }

    if (all.length) {
      const extra =
        all.length +
        1 -
        offerSheet.getMaxRows();

      if (extra > 0) {
        offerSheet.insertRowsAfter(
          offerSheet.getMaxRows(),
          extra
        );
      }

      offerSheet.getRange(
        2,
        1,
        all.length,
        FG.OFFER_HEAD.length
      ).setValues(all);
    }

    const states = FG.SOURCES.map(
      source => [
        source,

        baseline.has(source),

        succeeded.has(source)
          ? now
          : (
              oldStates.find(
                row => row[0] === source
              ) || []
            )[2] || ''
      ]
    );

    stateSheet.getRange(
      2,
      1,
      states.length,
      3
    ).setValues(states);

    fgLog_(
      'INFO',

      'SYSTEM',

      'Nguồn thành công: ' +
      succeeded.size +
      '/5; ưu đãi mới: ' +
      newIds.size
    );

  } finally {
    lock.releaseLock();
  }

  dispatchNotifications();
}


// ============================================
// 13. ĐỌC NHẬT KÝ
// ============================================

function fgRowMap_(
  sheet,
  width
) {
  if (
    sheet.getLastRow() < 2
  ) {
    return new Map();
  }

  return new Map(
    sheet.getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      width
    )

      .getValues()

      .map(
        (row, i) => [
          String(row[0]),

          {
            row: i + 2,
            values: row
          }
        ]
      )
  );
}


// ============================================
// 14. GỬI DỮ LIỆU SANG CLOUDFLARE
// ============================================

function fgSendWorker_(
  path,
  data
) {
  const properties =
    PropertiesService.getScriptProperties();

  const worker = String(
    properties.getProperty(
      'WORKER_URL'
    ) || ''
  ).replace(/\/$/, '');

  const secret = properties.getProperty(
    'BRIDGE_SECRET'
  );

  if (
    !worker ||
    !secret
  ) {
    throw new Error(
      'Thiếu WORKER_URL hoặc BRIDGE_SECRET'
    );
  }

  const response = UrlFetchApp.fetch(
    worker + path,

    {
      method: 'post',

      contentType:
        'application/json',

      muteHttpExceptions: true,

      headers: {
        Authorization:
          'Bearer ' + secret
      },

      payload: JSON.stringify(
        data
      )
    }
  );

  const body =
    response.getContentText();

  let result = {};

  try {
    result = JSON.parse(
      body
    );
  } catch (_) {}

  if (
    response.getResponseCode() >= 300 ||
    !result.ok
  ) {
    throw new Error(
      'Worker ' +
      response.getResponseCode() +
      ': ' +
      body.slice(0, 250)
    );
  }

  return result;
}


// ============================================
// 15. THÔNG BÁO MESSENGER CHỐNG TRÙNG
// ============================================

function dispatchNotifications() {
  const lock =
    LockService.getScriptLock();

  if (!lock.tryLock(3000)) {
    return;
  }

  try {
    const offers = fgActive_(
      'ALL',
      FG.MAX_OFFERS_API
    ).filter(
      offer =>
        offer.confidence === 'HIGH'
    );

    const offerSheet =
      fg_(FG.OFFERS);

    const raw =
      offerSheet.getLastRow() > 1

        ? offerSheet.getRange(
            2,
            1,
            offerSheet.getLastRow() - 1,
            FG.OFFER_HEAD.length
          ).getValues()

        : [];

    const announced = new Set(
      raw
        .filter(
          row =>
            row[11] === 'ACTIVE' &&
            fgTrue_(row[16])
        )

        .map(
          row => String(row[0])
        )
    );

    const eligible = offers.filter(
      offer =>
        announced.has(offer.id) &&

        fgMs_(offer.firstSeen) >
          Date.now() - 24 * 3600000
    );

    if (!eligible.length) {
      dispatchExpiredPageUpdates_();
      return;
    }

    const userSheet =
      fg_(FG.USERS);

    const users =
      userSheet.getLastRow() > 1

        ? userSheet.getRange(
            2,
            1,
            userSheet.getLastRow() - 1,
            6
          ).getValues()

        : [];

    const recipients = users.filter(
      row =>
        fgTrue_(row[1]) &&

        Number(row[3]) >=
          Date.now() -
          23 * 3600000 &&

        Number(row[3]) <= Date.now()
    );

    const deliverySheet =
      fg_(FG.DELIVERIES);

    const deliveryLog = fgRowMap_(
      deliverySheet,
      FG.DELIVERY_HEAD.length
    );

    let tasks = [];

    for (const offer of eligible) {
      for (const user of recipients) {
        const preferences = fgPrefs_(
          user[2]
        );

        const source =
          offer.source === 'STEAM_FTK'
            ? 'STEAM'
            : offer.source;

        if (
          !preferences.includes(
            source
          )
        ) {
          continue;
        }

        const psid = String(
          user[0]
        );

        const key =
          offer.id +
          ':' +
          String(
            offer.firstSeen || ''
          ).slice(0, 10) +
          '|' +
          psid;

        const prior =
          deliveryLog.get(key);

        const attempts = Number(
          prior?.values[4] || 0
        );

        if (
          prior &&

          (
            prior.values[3] === 'SENT' ||

            (
              prior.values[3] === 'SENDING' &&

              Date.now() -
                fgMs_(prior.values[5]) <
                15 * 60000
            ) ||

            attempts >= 3
          )
        ) {
          continue;
        }

        tasks.push({
          key,
          psid,
          offer,

          preference:
            fgPrefText_(
              user[2]
            ),

          lastInbound:
            Number(
              user[3]
            ),

          attempts
        });
      }
    }

    tasks = tasks.slice(
      0,
      FG.MAX_DELIVERIES
    );

    for (const task of tasks) {
      const row = [
        task.key,
        task.offer.id,
        task.psid,
        'SENDING',
        task.attempts + 1,
        fgNow_(),
        ''
      ];

      const previous =
        deliveryLog.get(
          task.key
        );

      if (previous) {
        deliverySheet.getRange(
          previous.row,
          1,
          1,
          7
        ).setValues([row]);

      } else {
        deliverySheet.appendRow(
          row
        );
      }
    }

    for (
      let offset = 0;
      offset < tasks.length;
      offset += 20
    ) {
      const batch = tasks.slice(
        offset,
        offset + 20
      );

      try {
        const response = fgSendWorker_(
          '/internal/notify',

          {
            deliveries: batch.map(
              task => ({
                key: task.key,
                psid: task.psid,
                offer: task.offer,

                lastInbound:
                  task.lastInbound,

                preference:
                  task.preference
              })
            )
          }
        );

        const statuses = new Map(
          (
            response.results || []
          ).map(
            x => [
              String(x.key),
              x
            ]
          )
        );

        const currentRows = fgRowMap_(
          deliverySheet,
          7
        );

        for (const task of batch) {
          const outcome =
            statuses.get(task.key);

          const row =
            currentRows.get(
              task.key
            )?.row;

          if (!row) continue;

          deliverySheet.getRange(
            row,
            4,
            1,
            4
          ).setValues([
            [
              outcome?.ok === true
                ? 'SENT'
                : 'ERROR',

              task.attempts + 1,

              fgNow_(),

              String(
                outcome?.error ||
                (
                  outcome?.ok
                    ? ''
                    : 'Không có kết quả'
                )
              ).slice(0, 200)
            ]
          ]);
        }

      } catch (err) {
        fgLog_(
          'ERROR',
          'NOTIFY',
          err.message
        );

        const currentRows = fgRowMap_(
          deliverySheet,
          7
        );

        for (const task of batch) {
          const row =
            currentRows.get(
              task.key
            )?.row;

          if (!row) continue;

          deliverySheet.getRange(
            row,
            4,
            1,
            4
          ).setValues([
            [
              'ERROR',

              task.attempts + 1,

              fgNow_(),

              String(
                err.message
              ).slice(0, 200)
            ]
          ]);
        }
      }
    }

    dispatchPagePosts_(
      eligible
    );

    dispatchExpiredPageUpdates_();

  } finally {
    lock.releaseLock();
  }
}


// ============================================
// 16. TỰ ĐĂNG FACEBOOK PAGE
// ============================================

function dispatchPagePosts_(offers) {
  const postSheet =
    fg_(FG.POSTS);

  const existing = fgRowMap_(
    postSheet,
    FG.POST_HEAD.length
  );

  const pending = offers.filter(
    offer => {
      const key =
        'POST:' +
        offer.id +
        ':' +
        String(
          offer.firstSeen || ''
        ).slice(0, 10);

      const item =
        existing.get(key);

      return (
        !item ||

        (
          item.values[2] !== 'POSTED' &&

          (
            item.values[2] !== 'SENDING' ||

            Date.now() -
              fgMs_(item.values[4]) >
              15 * 60000
          ) &&

          Number(
            item.values[3]
          ) < 3
        )
      );
    }
  ).slice(
    0,
    FG.MAX_PAGE_POSTS
  );

  for (const offer of pending) {
    const key =
      'POST:' +
      offer.id +
      ':' +
      String(
        offer.firstSeen || ''
      ).slice(0, 10);

    const old =
      existing.get(key);

    const attempts =
      Number(
        old?.values[3] || 0
      ) + 1;

    const row = [
      key,
      offer.id,
      'SENDING',
      attempts,
      fgNow_(),
      '',
      '',
      '',
      ''
    ];

    if (old) {
      postSheet.getRange(
        old.row,
        1,
        1,
        9
      ).setValues([row]);

    } else {
      postSheet.appendRow(row);
    }

    try {
      const res = fgSendWorker_(
        '/internal/page-post',

        {
          offer
        }
      );

      const target = fgRowMap_(
        postSheet,
        9
      ).get(key)?.row;

      if (target) {
        postSheet.getRange(
          target,
          3,
          1,
          5
        ).setValues([
          [
            res.posted
              ? 'POSTED'
              : res.skipped
                ? 'DISABLED'
                : 'ERROR',

            res.skipped
              ? 0
              : attempts,

            fgNow_(),

            String(
              res.postId || ''
            ),

            String(
              res.error || ''
            )
          ]
        ]);
      }

    } catch (err) {
      const target = fgRowMap_(
        postSheet,
        9
      ).get(key)?.row;

      if (target) {
        postSheet.getRange(
          target,
          3,
          1,
          5
        ).setValues([
          [
            'ERROR',
            attempts,
            fgNow_(),
            '',
            String(
              err.message
            ).slice(0, 200)
          ]
        ]);
      }

      fgLog_(
        'WARN',
        'PAGE',
        err.message
      );
    }
  }
}


// ============================================
// 17. CẬP NHẬT BÀI FACEBOOK HẾT HẠN
// ============================================

function dispatchExpiredPageUpdates_() {
  const postSheet =
    fg_(FG.POSTS);

  const offerSheet =
    fg_(FG.OFFERS);

  if (
    !postSheet ||
    !offerSheet ||

    postSheet.getLastRow() < 2 ||

    offerSheet.getLastRow() < 2
  ) {
    return;
  }

  const offers = offerSheet.getRange(
    2,
    1,
    offerSheet.getLastRow() - 1,
    FG.OFFER_HEAD.length
  ).getValues();

  const byId = new Map(
    offers.map(
      row => [
        String(row[0]),
        row
      ]
    )
  );

  const posts = postSheet.getRange(
    2,
    1,
    postSheet.getLastRow() - 1,
    FG.POST_HEAD.length
  ).getValues();

  let processed = 0;

  for (
    let i = 0;
    i < posts.length;
    i++
  ) {
    if (
      processed >= 5
    ) {
      break;
    }

    const post =
      posts[i];

    const offer = byId.get(
      String(post[1])
    );

    if (
      !offer ||

      offer[11] !== 'EXPIRED' ||

      post[2] !== 'POSTED' ||

      post[7] === 'UPDATED' ||

      !/^\d+_\d+$/.test(
        String(
          post[5] || ''
        )
      )
    ) {
      continue;
    }

    if (
      fgMs_(post[8]) &&

      Date.now() -
        fgMs_(post[8]) <
        24 * 3600000
    ) {
      continue;
    }

    processed++;

    try {
      const res = fgSendWorker_(
        '/internal/page-expired',

        {
          postId:
            String(post[5]),

          title:
            String(offer[2])
        }
      );

      postSheet.getRange(
        i + 2,
        8,
        1,
        2
      ).setValues([
        [
          res.updated
            ? 'UPDATED'
            : res.skipped
              ? 'DISABLED'
              : 'ERROR',

          fgNow_()
        ]
      ]);

    } catch (err) {
      postSheet.getRange(
        i + 2,
        8,
        1,
        2
      ).setValues([
        [
          'ERROR',
          fgNow_()
        ]
      ]);

      fgLog_(
        'WARN',
        'PAGE_UPDATE',
        err.message
      );
    }
  }
}


// ============================================
// 18. BẢN TIN HẰNG TUẦN
// ============================================

function runWeeklyDigest() {
  setupSystem();

  const week = Utilities.formatDate(
    new Date(),

    'Asia/Ho_Chi_Minh',

    "yyyy-'W'ww"
  );

  const digestSheet =
    fg_(FG.DIGEST);

  const old = fgRowMap_(
    digestSheet,
    4
  ).get(week);

  if (
    old &&
    String(old.values[1]) === 'POSTED'
  ) {
    return;
  }

  const offers = fgActive_(
    'ALL',
    20
  )
    .filter(
      offer =>
        offer.confidence === 'HIGH'
    )
    .slice(0, 6);

  if (!offers.length) {
    fgLog_(
      'INFO',

      'DIGEST',

      'Không có ưu đãi đủ xác minh.'
    );

    return;
  }

  try {
    const result = fgSendWorker_(
      '/internal/digest',

      {
        week,
        offers
      }
    );

    const row = [
      week,

      result.posted
        ? 'POSTED'
        : result.skipped
          ? 'DISABLED'
          : 'ERROR',

      fgNow_(),

      String(
        result.postId ||
        result.error ||
        ''
      )
    ];

    if (old) {
      digestSheet.getRange(
        old.row,
        1,
        1,
        4
      ).setValues([row]);

    } else {
      digestSheet.appendRow(
        row
      );
    }

  } catch (err) {
    const row = [
      week,
      'ERROR',
      fgNow_(),

      String(
        err.message
      ).slice(0, 180)
    ];

    if (old) {
      digestSheet.getRange(
        old.row,
        1,
        1,
        4
      ).setValues([row]);

    } else {
      digestSheet.appendRow(
        row
      );
    }

    fgLog_(
      'ERROR',
      'DIGEST',
      err.message
    );
  }
}


// ============================================
// 19. CÀI LỊCH QUÉT MỖI GIỜ
// ĐÃ SỬA LỖI deleteTrigger
// ============================================

function installHourlyTrigger() {
  const oldTriggers =
    ScriptApp.getProjectTriggers()
      .filter(
        trigger =>
          trigger.getHandlerFunction() ===
          'runScan'
      );

  // Truyền đúng một tham số Trigger.
  for (const trigger of oldTriggers) {
    ScriptApp.deleteTrigger(
      trigger
    );
  }

  ScriptApp.newTrigger('runScan')
    .timeBased()
    .everyHours(1)
    .create();

  console.log(
    'Đã cài Trigger quét ưu đãi mỗi giờ.'
  );
}


// ============================================
// 20. CÀI LỊCH BẢN TIN HẰNG TUẦN
// ĐÃ SỬA LỖI deleteTrigger
// ============================================

function installWeeklyDigestTrigger() {
  const oldTriggers =
    ScriptApp.getProjectTriggers()
      .filter(
        trigger =>
          trigger.getHandlerFunction() ===
          'runWeeklyDigest'
      );

  // Truyền đúng một tham số Trigger.
  for (const trigger of oldTriggers) {
    ScriptApp.deleteTrigger(
      trigger
    );
  }

  ScriptApp.newTrigger(
    'runWeeklyDigest'
  )
    .timeBased()
    .onWeekDay(
      ScriptApp.WeekDay.SUNDAY
    )
    .atHour(19)
    .inTimezone(
      'Asia/Ho_Chi_Minh'
    )
    .create();

  console.log(
    'Đã cài Trigger bản tin Chủ nhật lúc khoảng 19 giờ.'
  );
}
