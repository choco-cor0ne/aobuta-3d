// 聖地データ
//
// position     : ピンを立てる位置（経度・緯度）。座標は OpenStreetMap で確認
// view         : 地点を選んだときの視点
//   自動  { heading } … 見る方角（北=0, 東=90, 南=180, 西=270）。少し離れた上空から見下ろす
//   手動  { camera: { longitude, latitude, height }, angle: { pitch, yaw } }
//         開発サーバーの調整モード（?adjust）の「今の視点を記録」で得たものを貼り付ける
// appearances  : 登場する作品と話数ごとのシーン。視聴の進み具合で絞り込むのに使う
//   work   … WORKS のキー
//   eps    … 話数の配列（劇場版は省略）
//   scene  … シーンの説明
//   video  … パネルに埋め込む動画（VIDEOS のキーと開始秒）。省略するとその編の動画（VIDEOS に編と同じキーがあれば）。
//            編の動画が無ければ、パネルはその話のショート動画から始まる
// sources      : src/data/sources.js のキー
// approx       : true なら位置はおおよそ（出典に正確な場所が無いもの）
// kind         : "scenery" なら作中の景色として映っただけの場所（通り・路地・交差点・眺めなど）。
//                省略すると、駅・神社・浜・店など一般にも名所や施設と言える「スポット」。ピンの色を分ける

/** 放送・公開順。視聴の進み具合はこの順で判定する */
export const WORKS = {
  bunny:      { label: "TV『バニーガール先輩の夢を見ない』", short: "TV 1期", eps: 13 },
  yumemiru:   { label: "劇場版『ゆめみる少女の夢を見ない』", short: "ゆめみる少女" },
  odekake:    { label: "劇場版『おでかけシスターの夢を見ない』", short: "おでかけシスター" },
  randoseru:  { label: "劇場版『ランドセルガールの夢を見ない』", short: "ランドセルガール" },
  santa:      { label: "TV『サンタクロースの夢を見ない』", short: "TV 2期（大学生編）", eps: 13 },
  dearfriend: { label: "劇場版『ディアフレンドの夢を見ない』", short: "ディアフレンド" },
};

/**
 * 原作タイトル（編）ごとの区切り。表示名と絞り込みに使う。放送・公開順
 *   work … WORKS のキー、from/to … TV 版の話数の範囲（劇場版は省略）
 *
 * TV 1期の区切りは一般に知られているもの。
 * TV 2期は公式に区切りが示されていないため、各話あらすじの中心のヒロインから推定した
 * （第1〜3話 広川卯月、第4〜7話 赤城郁実、第8〜10話 姫路紗良、第11〜13話 霧島透子・岩見沢寧々）。
 */
export const ARCS = [
  { key: "bunny",     work: "bunny", from: 1,  to: 3,  label: "バニーガール先輩" },
  { key: "petit",     work: "bunny", from: 4,  to: 6,  label: "プチデビル後輩" },
  { key: "logical",   work: "bunny", from: 7,  to: 8,  label: "ロジカルウィッチ" },
  { key: "siscon",    work: "bunny", from: 9,  to: 10, label: "シスコンアイドル" },
  { key: "orusuban",  work: "bunny", from: 11, to: 13, label: "おるすばん妹" },
  { key: "yumemiru",  work: "yumemiru",   label: "ゆめみる少女" },
  { key: "odekake",   work: "odekake",    label: "おでかけシスター" },
  { key: "randoseru", work: "randoseru",  label: "ランドセルガール" },
  { key: "singer",    work: "santa", from: 1,  to: 3,  label: "迷えるシンガー" },
  { key: "nightingale", work: "santa", from: 4, to: 7, label: "ナイチンゲール" },
  { key: "student",   work: "santa", from: 8,  to: 10, label: "マイスチューデント" },
  { key: "santa",     work: "santa", from: 11, to: 13, label: "サンタクロース" },
  { key: "dearfriend", work: "dearfriend", label: "ディアフレンド" },
];

/** 作品と話数から編を返す */
export function arcOf(work, ep) {
  return ARCS.find((a) => a.work === work && (a.from == null || ep == null || (ep >= a.from && ep <= a.to)))
    ?? ARCS.find((a) => a.work === work);
}

/** 編ごとの動画。キーは ARCS の key に合わせる（総集編のような広すぎる動画は使わない） */
// 各動画の中身がどの話か（ネタバレ防止の絞り込みに使う）。arc … 編（ARCS の key）、work と ep … その話（劇場版は ep を省く）
// 場面に付けた動画は地点の代表動画。絞り込みで隠れる話の動画なら、パネルには出さずショート動画の一覧だけにする
// 場面の video: { key: VIDEOS のキー, start: 秒 }。start を書くと、その場所がそのまま映る時刻から再生する（例: 3:16 → 196）
// 地点の buildings: [{ id: PLATEAU の gml_id, box: [西, 南, 東, 北] }] は、地点を選んだときに目立たせる建物
//   橋（gml_id が brid_…）は box を省く（橋のデータには範囲が無い。夜の光ではなく色の付け外しで点滅させる）
export const VIDEOS = {
  bunny:      { id: "8OSlvHHyb2A", title: "アニメ「青春ブタ野郎」シリーズ｜バニーガール先輩編", arc: "bunny" },
  petit:      { id: "I1al4TT2UfY", title: "アニメ「青春ブタ野郎」シリーズ｜プチデビル後輩編", arc: "petit" },
  logical:    { id: "4WLZ-t8coCM", title: "アニメ「青春ブタ野郎」シリーズ｜ロジカルウィッチ編", arc: "logical" },
  orusuban:   { id: "35qs6aFyf9A", title: "アニメ「青春ブタ野郎」シリーズ｜おるすばん妹編", arc: "orusuban" },
  odekake:    { id: "Chwh1IboZWg", title: "劇場アニメ「青春ブタ野郎はおでかけシスターの夢を見ない」本予告", arc: "odekake" },
  randoseru:  { id: "vgJtBhydIdY", title: "アニメ「青春ブタ野郎」シリーズ | ランドセルガール編", arc: "randoseru" },
  singer:     { id: "_EsnFzV-3Xc", title: "アニメ「青春ブタ野郎」シリーズ | 迷えるシンガー編", arc: "singer" },
  nightingale: { id: "avn7iGlPvYo", title: "アニメ「青春ブタ野郎」シリーズ | ナイチンゲール編", arc: "nightingale" },
  student:    { id: "f36KYOj944Y", title: "アニメ「青春ブタ野郎」シリーズ | マイスチューデント編", arc: "student" },
  santa:      { id: "13nCCXqoHGQ", title: "アニメ「青春ブタ野郎」シリーズ | サンタクロース編", arc: "santa" },
  tomoe:      { id: "B34KJjFa4QI", title: "古賀朋絵とのちょっと変わった出会い（TV 1期 第2話・ショート）", vertical: true, work: "bunny", ep: 2 },
  ed:         { id: "JoWXo6WuLqA", title: "青春ブタ野郎はバニーガール先輩の夢を見ない EDテーマ「不可思議のカルテ」桜島麻衣ソロVer.", work: "bunny", ep: 1 },
  bunny1pick2: { id: "j0SU0GR2RuE", title: "TV 1期 第1話 ピックアップ❷（ショート）", vertical: true, work: "bunny", ep: 1 },
  bunny3pick3: { id: "UniHvfW8X14", title: "TV 1期 第3話 ピックアップ❸（ショート）", vertical: true, work: "bunny", ep: 3 },
  bunny5pick2: { id: "W7YeGuq-wwA", title: "TV 1期 第5話 ピックアップ❷（ショート）", vertical: true, work: "bunny", ep: 5 },
  bunny6pick2: { id: "U21ZOqImz7U", title: "TV 1期 第6話 ピックアップ❷（ショート）", vertical: true, work: "bunny", ep: 6 },
  bunny6pick3: { id: "-JEIAnquK5o", title: "TV 1期 第6話 ピックアップ❸（ショート）", vertical: true, work: "bunny", ep: 6 },
  yumemiruPick7: { id: "TUMTYgH5-zs", title: "ゆめみる少女 ピックアップ❼（ショート）", vertical: true, work: "yumemiru" },
  siscon:     { id: "htup5alPk6Y", title: "アニメ「青春ブタ野郎」シリーズ｜シスコンアイドル編", arc: "siscon" },
  santa10pick2: { id: "Gccgf_Hv5Oo", title: "TV 2期 第10話 ピックアップ❷（ショート）", vertical: true, work: "santa", ep: 10 },
  yumemiruArc: { id: "G7ZOkXybuWY", title: "アニメ「青春ブタ野郎」シリーズ｜ゆめみる少女編", arc: "yumemiru" },
  odekakeArc: { id: "aBdJh5Ieb7w", title: "アニメ「青春ブタ野郎」シリーズ｜おでかけシスター編", arc: "odekake" },
  dearfriend: { id: "faxW6yDjApU", title: "劇場アニメ「青春ブタ野郎はディアフレンドの夢を見ない」公開告知（ショート）", vertical: true, arc: "dearfriend" },
};

export const SPOTS = [
  {
    id: "library",
    name: "藤沢市総合市民図書館",
    access: "湘南台駅 東口から徒歩約10分。館内の撮影は事前申請が必要。",
    position: { longitude: 139.47307, latitude: 35.39559 },
    buildings: [{ id: "bldg_ccf5b096-233c-4697-aa93-7baf095c116c", box: [139.4727884, 35.3953013, 139.4733651, 35.3958914] }],
    view: { camera: { longitude: 139.4768389, latitude: 35.3962213, height: 92.3 }, angle: { pitch: 80.5, yaw: 97.2 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "咲太が、バニーガール姿の麻衣と初めて出会う図書館。周りの人には麻衣が見えていない。", video: { key: "bunny", start: 6 } },
    ],
    sources: ["walker2023", "abema", "toretabi", "collab2026"],
  },
  {
    id: "fujisawa-st",
    name: "藤沢駅（北口・サンパール広場／南口デッキ）",
    access: "JR東海道線・小田急江ノ島線・江ノ電",
    position: { longitude: 139.4875661, latitude: 35.3386037 },
    buildings: [
      { id: "bldg_7e2a7d90-3c90-45b7-b2fb-8dcd173e6149", box: [139.486717, 35.338295, 139.487789, 35.339113] }, // 運輸倉庫施設
      { id: "bldg_cf1d8441-c6e0-431d-8096-41a4a52cd133", box: [139.487711, 35.338781, 139.488432, 35.338878] }, // 運輸倉庫施設
      { id: "bldg_d2c67029-f911-48e6-b95f-d41a29231f04", box: [139.487715, 35.338365, 139.488068, 35.338761] }, // 商業系複合施設
      { id: "bldg_4440addc-6059-4d8e-9f3c-7b82c26170b8", box: [139.486122, 35.33846, 139.48649, 35.338918] }, // 運輸倉庫施設
      { id: "bldg_fa01cf1a-2be6-4cc5-a5ed-f352571fcc59", box: [139.486717, 35.338939, 139.48733, 35.339249] }, // 商業系複合施設
      { id: "bldg_ee161667-323e-4411-923b-40b9d9699cc0", box: [139.486338, 35.338712, 139.486841, 35.338828] }, // 運輸倉庫施設
      { id: "bldg_d9544234-77ed-46de-b9c3-21d1ded09661", box: [139.485293, 35.338813, 139.486836, 35.338951] }, // 運輸倉庫施設
      { id: "bldg_92707760-ee8b-4b50-826d-21d5200057ce", box: [139.486586, 35.339009, 139.486724, 35.339119] }, // 商業系複合施設
      { id: "bldg_e5f7853a-3cf1-4f7a-b240-fca0aafa2537", box: [139.484904, 35.338633, 139.486265, 35.338788] }, // 運輸倉庫施設
    ],
    view: { camera: { longitude: 139.486873, latitude: 35.3413794, height: 124 }, angle: { pitch: 76.1, yaw: 181 } },
    appearances: [
      { work: "bunny", eps: [1, 2], scene: "咲太の最寄り駅。オープニングは北口側が描かれる。第1〜2話では麻衣が駅でクリームパンを買う。", video: { key: "bunny", start: 86 } },
      { work: "bunny", eps: [7], scene: "北口のサンパール広場が登場する（現在は再整備されている）。", video: { key: "logical" } },
      { work: "odekake", scene: "南口のデッキが、劇場版公開記念の公式スタンプラリーの地点になった。" },
    ],
    sources: ["walker2023", "stamp2023", "abema", "toretabi"],
  },
  {
    id: "koban",
    kind: "scenery",
    name: "藤沢駅北口交番",
    access: "藤沢駅 北口すぐ",
    position: { longitude: 139.4879, latitude: 35.3391 },
    buildings: [{ id: "bldg_703a4a57-775a-41ca-8274-bb811e8b78b8", box: [139.4879232, 35.3390944, 139.4879936, 35.3391289] }],
    view: { heading: 200 },
    appearances: [
      { work: "bunny", eps: [2], scene: "朋絵のお尻を蹴った咲太が警官に呼び止められ、二人で交番から出てくる。" },
    ],
    sources: ["shioricho1"],
  },
  {
    id: "biccamera",
    name: "ビックカメラ 藤沢店（ジュンク堂書店）",
    access: "藤沢駅 北口すぐ",
    position: { longitude: 139.4882126, latitude: 35.339936 },
    buildings: [
      { id: "bldg_bf8b1f51-f9b5-4b2a-a24c-67bf8ab453cd", box: [139.487969, 35.33929, 139.488616, 35.339815] }, // 商業施設
      { id: "bldg_a942b163-7876-4df5-b205-d168d133d1b6", box: [139.487994, 35.339812, 139.488424, 35.340033] }, // 商業施設
    ],
    view: { camera: { longitude: 139.4866633, latitude: 35.3362001, height: 198 }, angle: { pitch: 66.7, yaw: -31 } },
    appearances: [
      { work: "bunny", eps: [7], scene: "ポニーテールの双葉と書店で話し、店の外へ出る。" },
    ],
    sources: ["shioricho1", "tianlang"],
  },
  {
    id: "saikaya",
    name: "藤沢駅北口バスターミナル（さいか屋前）",
    access: "藤沢駅 北口すぐ",
    position: { longitude: 139.48703, latitude: 35.33987 },
    buildings: [
      { id: "bldg_688d2b47-6413-4df0-ad30-20df1e0ab0e1", box: [139.486427, 35.339462, 139.487442, 35.340085] }, // 商業施設
    ],
    view: { heading: 160 },
    appearances: [
      { work: "yumemiru", scene: "さいか屋前の階段で、咲太が朋絵に事情を話す。", video: { key: "yumemiruArc", start: 452 } },
      { work: "santa", eps: [9], scene: "咲太と紗良がさいか屋のカフェ（作中「TOM'S CAFE」）に入る。" },
      { work: "santa", eps: [10], scene: "紗良が咲太を待ち伏せする。" },
    ],
    sources: ["tianlang_movie", "xckb_yume", "shioricho2"],
  },
  {
    id: "ginza-dori",
    kind: "scenery",
    name: "銀座通り（北口の歩行者専用道）",
    access: "藤沢駅 北口からデッキを下りてすぐ",
    position: { longitude: 139.48631, latitude: 35.33992 },
    view: { heading: 70 },
    appearances: [
      { work: "bunny", eps: [7], scene: "バイト先に来た麻衣と、夜道を一緒に帰る。双葉が入るネットカフェ（実在しない）もこの脇という設定。" },
      { work: "santa", eps: [2], scene: "バイト帰りの咲太が朋絵と会う。" },
      { work: "santa", eps: [9], scene: "咲太と紗良がカフェへ向かって歩く。" },
      { work: "dearfriend", scene: "北口のデッキから銀座通りへ下りる階段で、咲太が立ち尽くす。" },
    ],
    sources: ["shioricho1", "shioricho2", "tianlang", "astral_df"],
  },
  {
    id: "yanagi-dori",
    kind: "scenery",
    name: "柳通り",
    access: "藤沢駅 北口からすぐ",
    position: { longitude: 139.48828, latitude: 35.34014 },
    view: { heading: 60 },
    appearances: [
      { work: "bunny", eps: [1], scene: "クリームパンを買ったあと咲太が歩く通り。" },
      { work: "bunny", eps: [2], scene: "買い物帰りの咲太と麻衣。" },
      { work: "bunny", eps: [9], scene: "カフェ・ベローチェ近くの横断歩道を 3 人で渡って登校する。" },
      { work: "odekake", scene: "終盤、駅へ向かう咲太と琴美。「駅北口・柳通り」の看板の下の交差点。" },
      { work: "santa", eps: [2], scene: "のどかが卯月のことを相談しながら咲太と歩く（みずほ銀行の辺り）。" },
    ],
    sources: ["shioricho1", "shioricho2", "astral_ode", "xckb_ode"],
  },
  {
    id: "yanagi-footbridge",
    kind: "scenery",
    name: "柳通りの歩道橋（ハッピージーフジサワ横）",
    access: "藤沢駅 北口から徒歩約3分",
    position: { longitude: 139.48792, latitude: 35.34025 },
    view: { heading: 120 },
    appearances: [
      { work: "bunny", eps: [5], scene: "咲太と双葉が「自分より大きい相手に勝つには」と話す。" },
      { work: "randoseru", scene: "柳通りの歩道橋のカット。" },
      { work: "dearfriend", scene: "咲太が走るカット。" },
    ],
    sources: ["shioricho1", "touyoko", "astral_rando", "astral_df"],
  },
  {
    id: "dennys",
    name: "デニーズ 藤沢駅北口店",
    access: "藤沢駅 北口から徒歩約7分",
    position: { longitude: 139.4838056, latitude: 35.34153 },
    buildings: [
      { id: "bldg_fed6b3d8-8cbb-4d6e-817d-0d83222a7994", box: [139.483642, 35.341423, 139.483946, 35.341656] }, // 商業施設
    ],
    view: { heading: 200 },
    appearances: [
      { work: "bunny", eps: [4], scene: "咲太・国見・朋絵のバイト先「ベニーズ」のモデルとされる店。以後も食事の場面でたびたび登場する。", video: { key: "petit", start: 123 } },
    ],
    sources: ["abema", "travel"],
  },
  {
    id: "gatepark",
    kind: "scenery",
    name: "藤沢ゲートパーク付近の歩道",
    access: "藤沢駅 北口から徒歩約6分",
    position: { longitude: 139.49062, latitude: 35.34019 },
    view: { heading: 250 },
    appearances: [
      { work: "bunny", eps: [3], scene: "咲太と別れた麻衣が、ひとりで歩く。" },
    ],
    sources: ["shioricho1"],
  },
  {
    id: "asahicho",
    kind: "scenery",
    name: "朝日町の通り（御所ヶ谷橋の手前のコンビニ）",
    access: "藤沢駅 北口から徒歩約8分",
    position: { longitude: 139.49267, latitude: 35.3404 },
    view: { heading: 20 },
    appearances: [
      { work: "bunny", eps: [1], scene: "麻衣のことを考えて、咲太が走り出す（アットパーク藤沢朝日町の辺り）。" },
      { work: "bunny", eps: [3], scene: "バイトのあと、咲太が眠気覚ましのドリンクを買うコンビニ（作中は「24」、実際はセブン-イレブン 藤沢朝日町店）。" },
    ],
    sources: ["shioricho1", "tianlang"],
  },
  {
    id: "goshogaya",
    kind: "scenery",
    name: "御所ヶ谷橋",
    access: "藤沢駅 北口から徒歩約10分",
    position: { longitude: 139.4927888, latitude: 35.3414982 },
    view: { camera: { longitude: 139.4936056, latitude: 35.3444877, height: 315.8 }, angle: { pitch: 50, yaw: -200 } },
    appearances: [
      { work: "odekake", scene: "劇場版『おでかけシスター』公開記念の公式スタンプラリーで地点に選ばれた橋。" },
      { work: "bunny", eps: [1], scene: "咲太が家へ走って橋を渡る。" },
      { work: "bunny", eps: [2], scene: "買い物帰りに橋の上で咲太と麻衣が話す。" },
      { work: "bunny", eps: [9], scene: "入れ替わった麻衣（のどか）と話しながら登校する。" },
      { work: "yumemiru", scene: "事故のあとの、雪の御所ヶ谷橋。" },
    ],
    sources: ["stamp2023", "shioricho1", "tianlang", "xckb_yume"],
  },
  {
    id: "goshogaya-park",
    kind: "scenery",
    name: "御所ヶ谷公園（朋絵と出会う公園）",
    access: "藤沢駅 北口から徒歩約12分（御所ヶ谷橋を渡って坂を上る途中）",
    position: { longitude: 139.4935, latitude: 35.3432 },
    view: { heading: 20 },
    appearances: [
      { work: "bunny", eps: [2], scene: "迷子の女の子を見つけた咲太が朋絵と出会い、お尻を蹴り合う。", video: { key: "tomoe" } },
      { work: "bunny", eps: [9], scene: "入れ替わったのどかが麻衣に「大嫌い」と言う。走ってきた麻衣と咲太が会う場面も。" },
      { work: "yumemiru", scene: "事故のあと、誰もいない公園。" },
      { work: "odekake", scene: "公園脇の三叉路で、中学校の方から来た花楓と咲太・麻衣が会う。" },
      { work: "dearfriend", scene: "咲太がうさぎの着ぐるみと向き合う。" },
    ],
    sources: ["shioricho1", "tianlang", "xckb_yume", "xckb_ode", "astral_df"],
  },
  {
    id: "goshogaya-view",
    kind: "scenery",
    name: "御所ヶ谷児童遊園の近くから見下ろす街",
    access: "御所ヶ谷公園から徒歩約3分",
    position: { longitude: 139.49169, latitude: 35.34308 },
    view: { camera: { longitude: 139.4919594, latitude: 35.343249, height: 41.9 }, angle: { pitch: 87.5, yaw: 133 } }, // 丘の上から街を見下ろす、地上の目線
    appearances: [
      { work: "bunny", eps: [1], scene: "図書館の場面のあとに映る朝の街の眺め（3話・9話などでも）。" },
      { work: "dearfriend", scene: "終盤の「二年後」のカット（いまは植え込みで見えにくい）。" },
    ],
    sources: ["shioricho1", "astral_df"],
  },
  {
    id: "fujigaoka-alley",
    kind: "scenery",
    name: "御所ヶ谷公園近くの路地（藤が岡2丁目）",
    access: "御所ヶ谷公園から徒歩約2分",
    position: { longitude: 139.49417, latitude: 35.34361 },
    view: { heading: 300 },
    appearances: [
      { work: "bunny", eps: [10], scene: "咲太とのどかが家族の話をしながら歩く。" },
      { work: "bunny", eps: [11], scene: "会見のあと、麻衣が「咲太が思ってるより好き」と伝える路地。" },
      { work: "odekake", scene: "二人がマンションへ向かう道。花楓と会う場面や、涼子の車が麻衣を迎えに来る場面。" },
    ],
    sources: ["shioricho1", "astral_ode"],
  },
  {
    id: "fujigaoka-home",
    kind: "scenery",
    name: "咲太と麻衣のマンションのあたり（藤が岡）",
    access: "藤沢駅 北口から徒歩約15分。住宅街なので静かに",
    approx: true,
    position: { longitude: 139.49414, latitude: 35.3445 },
    view: { heading: 200 },
    appearances: [
      { work: "bunny", eps: [9], scene: "9話冒頭の建物のカットがこの辺りに似ている。" },
      { work: "odekake", scene: "藤が岡15号バス停近くの交差点。マンション前で涼子の車が待つ場面や、花楓の電話で咲太が学校へ走り出す場面。" },
    ],
    sources: ["shioricho1", "xckb_ode"],
  },
  {
    id: "gohei-park",
    kind: "scenery",
    name: "御幣公園横の路地（花楓との「近道」）",
    access: "御所ヶ谷公園から徒歩約3分",
    position: { longitude: 139.49239, latitude: 35.3455 },
    view: { heading: 180 },
    appearances: [
      { work: "bunny", eps: [12], scene: "動物園の帰り、咲太が花楓を「近道」に連れて行く。" },
    ],
    sources: ["shioricho1"],
  },
  {
    id: "fujisawa-danchi",
    kind: "scenery",
    name: "藤沢団地前の交差点",
    access: "御所ヶ谷公園から徒歩約5分",
    position: { longitude: 139.49536, latitude: 35.34511 },
    view: { heading: 30 },
    appearances: [
      { work: "bunny", eps: [12], scene: "花楓が中学校へ向かう場面（完全には一致しない）。" },
    ],
    sources: ["shioricho1"],
  },
  {
    id: "taisho-bridge",
    kind: "scenery",
    name: "大正橋（朋絵とのバイト帰り）",
    access: "藤沢駅 北口から徒歩約10分（御所ヶ谷橋から境川を 2 本上流）",
    position: { longitude: 139.48819, latitude: 35.34344 },
    view: { heading: 90 },
    appearances: [
      { work: "bunny", eps: [4], scene: "バイト帰りに朋絵が「恋人のふり」を続けてほしいと頼み、橋の上で翌日のデートの約束をする。" },
      { work: "santa", eps: [11], scene: "咲太と朋絵がバイト帰りに橋を渡る。" },
    ],
    sources: ["shioricho1", "shioricho2", "tianlang"],
  },
  {
    id: "taisho-alley",
    kind: "scenery",
    name: "大正橋を渡った先の路地",
    access: "大正橋から徒歩約2分",
    position: { longitude: 139.48958, latitude: 35.344 },
    view: { heading: 250 },
    appearances: [
      { work: "santa", eps: [11], scene: "朋絵が麻衣の事故の夢の話をし、ここで咲太と別れる。" },
    ],
    sources: ["shioricho2"],
  },
  {
    id: "mirokuji",
    kind: "scenery",
    name: "弥勒寺高架下交差点",
    access: "藤沢駅から徒歩約20分",
    position: { longitude: 139.50169, latitude: 35.34058 },
    view: { heading: 270 },
    appearances: [
      { work: "santa", eps: [8], scene: "麻衣の車の中で、咲太が今日は卯月とのデートに行けないと告げられる。" },
    ],
    sources: ["shioricho2"],
  },
  {
    id: "hospital",
    name: "藤沢市民病院（作中「藤沢総合市民病院」）",
    access: "藤沢本町駅から徒歩約10分。病院なので撮影は控えめに",
    position: { longitude: 139.4819223, latitude: 35.3510058 },
    buildings: [
      { id: "bldg_af47d9da-6d4d-4c89-b661-5bfa7f3497bb", box: [139.48105, 35.350308, 139.482645, 35.351329] }, // 藤沢市民病院
      { id: "bldg_a42ca828-9b71-4910-ba27-360c5825fcc8", box: [139.481811, 35.350618, 139.482472, 35.350876] }, // 文教厚生施設
    ],
    view: { camera: { longitude: 139.4826844, latitude: 35.3464381, height: 150 }, angle: { pitch: 77.6, yaw: 5 } },
    appearances: [
      { work: "bunny", eps: [8], scene: "咲太が運び込まれる病院。", video: { key: "logical", start: 221 } },
      { work: "bunny", eps: [12], scene: "花楓が入院する。" },
      { work: "bunny", eps: [13], scene: "花楓の記憶が戻る。病院を出て右に曲がったところで咲太が泣く。" },
      { work: "yumemiru", scene: "中学生の翔子が入院している病院。" },
    ],
    sources: ["shioricho1", "tianlang"],
  },
  {
    id: "enoden-fujisawa",
    name: "江ノ電 藤沢駅（ホーム）",
    access: "JR 藤沢駅 南口から連絡通路で",
    position: { longitude: 139.4872707, latitude: 35.3374159 },
    buildings: [
      { id: "bldg_9d40a866-3f6b-4608-8aa4-e89172a1596b", box: [139.487176, 35.337199, 139.488013, 35.33781] }, // 商業系複合施設
      { id: "bldg_06866d47-1be1-4bf5-95ac-b6465b81a05f", box: [139.48697, 35.336769, 139.487238, 35.337029] }, // 商業系複合施設
      { id: "bldg_c1ed8866-b6fa-400b-abea-709388bdf193", box: [139.48707, 35.336996, 139.487366, 35.337376] }, // 商業系複合施設
    ],
    view: { camera: { longitude: 139.4878708, latitude: 35.3399909, height: 105.5 }, angle: { pitch: 78.5, yaw: -185.9 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "咲太と麻衣が降りる駅。線路の終端の時計は 17 時 18 分。" },
      { work: "bunny", eps: [2], scene: "咲太が麻衣を待つ（「1時間38分も待たせる」）。" },
      { work: "bunny", eps: [5], scene: "ホーム中央の壁沿いのベンチに咲太が座る。" },
      { work: "odekake", scene: "日曜の朝、咲太が受験に向かう花楓を見送る。" },
      { work: "randoseru", scene: "卒業した麻衣が、最後に制服で江ノ電に乗って帰る。" },
    ],
    sources: ["tianlang", "xckb_ode", "rica"],
  },
  {
    id: "enoden-sideroad",
    kind: "scenery",
    name: "江ノ電沿いの道（藤沢〜石上）",
    access: "藤沢駅 南口から徒歩約5分",
    position: { longitude: 139.48619, latitude: 35.33508 },
    view: { heading: 180 },
    appearances: [
      { work: "santa", eps: [7], scene: "双葉との場面のあと、江ノ電が通る短いカット。" },
      { work: "santa", eps: [11], scene: "食事のあと、咲太と双葉が線路沿いを歩く。" },
    ],
    sources: ["shioricho2"],
  },
  {
    id: "shiminkaikan",
    name: "藤沢市民会館（成人式の会場）",
    access: "藤沢駅 南口から徒歩約10分",
    position: { longitude: 139.49004, latitude: 35.33329 },
    buildings: [{ id: "bldg_3c48ba41-9afa-4a1e-ad78-e05e53417abb", box: [139.4895488, 35.3330576, 139.4905098, 35.3337101] }],
    view: { heading: 160 },
    appearances: [
      { work: "santa", eps: [12], scene: "成人式の会場。麻衣が記者会見を開く。" },
    ],
    sources: ["shioricho2", "furaba"],
  },
  {
    id: "honkugenuma",
    name: "本鵠沼駅",
    access: "小田急江ノ島線（藤沢駅から3駅）",
    position: { longitude: 139.47487, latitude: 35.33078 },
    buildings: [{ id: "bldg_ce39ba04-c602-47fe-a056-a138dcaffd0c", box: [139.4747884, 35.3307232, 139.4749773, 35.3308716] }],
    view: { camera: { longitude: 139.4738489, latitude: 35.330363, height: 50 }, angle: { pitch: 72.7, yaw: -60.7 } },
    appearances: [
      { work: "bunny", eps: [8], scene: "双葉理央の最寄り駅。", video: { key: "logical", start: 153 } },
      { work: "odekake", scene: "公式スタンプラリーの地点。" },
    ],
    sources: ["abema", "stamp2023"],
  },
  {
    id: "kugenuma-kaigan-st",
    name: "鵠沼海岸駅",
    access: "小田急江ノ島線",
    position: { longitude: 139.4711716, latitude: 35.3207784 },
    buildings: [
      { id: "bldg_8c2704a7-9328-477d-b964-085362f06eec", box: [139.470954, 35.320422, 139.471421, 35.321066] }, // 藤沢警察署鵠沼海岸駅前交番
      { id: "bldg_bfadd881-1ef8-4aae-89f4-74a599b0c814", box: [139.471053, 35.320462, 139.471511, 35.321133] }, // 運輸倉庫施設
    ],
    view: { camera: { longitude: 139.4727142, latitude: 35.3190162, height: 111.5 }, angle: { pitch: 65, yaw: 30.6 } },
    appearances: [
      { work: "bunny", eps: [8], scene: "浴衣の双葉と咲太・国見が待ち合わせて、花火へ向かう。" },
    ],
    sources: ["shioricho1", "tianlang"],
  },
  {
    id: "aquarium",
    name: "新江ノ島水族館",
    access: "片瀬江ノ島駅から徒歩約3分",
    position: { longitude: 139.47944, latitude: 35.31008 },
    buildings: [
      { id: "bldg_7c2c4508-6bd6-4756-b7dc-ea128e9450b6", box: [139.479581, 35.309063, 139.480482, 35.309858] }, // 文教厚生施設
      { id: "bldg_f683d0d8-96cc-40ac-b428-caa25b16c460", box: [139.478968, 35.309626, 139.479779, 35.310624] }, // 新江ノ島水族館
      { id: "bldg_cd7806ef-f7ee-4526-9765-380896ae4e29", box: [139.478395, 35.310559, 139.479062, 35.311057] }, // 文教厚生施設
    ],
    view: { camera: { longitude: 139.4821791, latitude: 35.3088038, height: 57.6 }, angle: { pitch: 82.4, yaw: 67 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "バニーガールになる前の麻衣がひとりで訪れる水族館。", video: { key: "petit" } },
      { work: "bunny", eps: [5], scene: "咲太と朋絵がデートで訪れる。", video: { key: "petit" } },
      { work: "odekake", scene: "公式スタンプラリーの地点。" },
      { work: "yumemiru", scene: "水族館前の横断歩道。咲太は事故がここで起きると思っていた。" },
    ],
    sources: ["walker2023", "stamp2023", "abema", "toretabi", "tianlang_movie", "xckb_yume"],
  },
  {
    id: "nishihama",
    name: "片瀬西浜・鵠沼海水浴場",
    access: "片瀬江ノ島駅から徒歩約5分",
    position: { longitude: 139.4751026, latitude: 35.312738 },
    view: { camera: { longitude: 139.4762155, latitude: 35.3144619, height: 41 }, angle: { pitch: 83.7, yaw: 154 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "エンディング映像でヒロインたちが歩く海岸。", video: { key: "ed" } },
    ],
    sources: ["walker2023"],
  },
  {
    id: "katase-enoshima",
    name: "片瀬江ノ島駅",
    access: "小田急江ノ島線 終点",
    position: { longitude: 139.48350, latitude: 35.30887 },
    buildings: [
      { id: "bldg_d172da2e-1bd7-4383-8a77-e0bf312123fa", box: [139.483289, 35.308703, 139.483658, 35.308969] }, // 運輸倉庫施設
      { id: "bldg_96b36450-5a6b-4e1c-ad1a-da7b6eac90cf", box: [139.48269, 35.30883, 139.483509, 35.309468] }, // 運輸倉庫施設
    ],
    view: { camera: { longitude: 139.4846808, latitude: 35.3079093, height: 38.8 }, angle: { pitch: 80.8, yaw: 46.8 } },
    appearances: [
      { work: "bunny", eps: [8], scene: "海で夜を明かした翌朝、咲太たちが解散する駅。竜宮城を模した駅舎。", video: { key: "logical" } },
    ],
    sources: ["abema", "tetsudo"],
  },
  {
    id: "katase-bridge",
    kind: "scenery",
    name: "片瀬橋",
    access: "片瀬江ノ島駅から徒歩約2分",
    position: { longitude: 139.483449, latitude: 35.3077658 },
    buildings: [
      { id: "brid_57674f45-82ed-46eb-9d38-6c09147a9a11" }, // 片瀬橋
    ],
    view: { camera: { longitude: 139.4809602, latitude: 35.3076806, height: 82.5 }, angle: { pitch: 74.5, yaw: -89.1 } },
    appearances: [
      { work: "yumemiru", scene: "咲太が江の島入口交差点へ向かって走る。", video: { key: "yumemiruPick7" } },
      { work: "santa", scene: "大学生編のキービジュアルで、みんなが並ぶ橋。" },
    ],
    sources: ["xckb_yume", "shioricho2"],
  },
  {
    id: "enoshima-entrance",
    kind: "scenery",
    name: "江の島入口交差点（地下道の入口）",
    access: "片瀬江ノ島駅から徒歩約3分",
    position: { longitude: 139.4843787, latitude: 35.3073556 },
    view: { heading: 200 },
    appearances: [
      { work: "bunny", eps: [6], scene: "浜から江の島へ向かう咲太と朋絵が地下道を通る。", video: { key: "yumemiruPick7", start: 18 } },
      { work: "yumemiru", scene: "雪でスリップした車が交差点に突っ込む。弁天橋手前の「龍の灯籠」は翔子との待ち合わせ場所。", video: { key: "yumemiruPick7", start: 18 } },
      { work: "dearfriend", scene: "地下道入口の辺りから、片瀬橋越しに江の島を望むカット。" },
    ],
    sources: ["shioricho1", "tianlang_movie", "xckb_yume", "astral_df"],
  },
  {
    id: "sakaigawa",
    kind: "scenery",
    name: "境川 河口",
    access: "片瀬江ノ島駅のすぐ南",
    // 河口の位置は 3D 地図上で確認
    position: { longitude: 139.4823726, latitude: 35.3054274 },
    view: { camera: { longitude: 139.4759446, latitude: 35.3028335, height: 370 }, angle: { pitch: 63.6, yaw: 296.8 } },
    appearances: [
      { work: "bunny", eps: [5], scene: "米山がなくしたスマホのストラップを探す場面。", video: { key: "petit" } },
    ],
    sources: ["toretabi"],
  },
  {
    id: "higashihama",
    name: "片瀬東浜",
    access: "片瀬江ノ島駅から徒歩約3分",
    position: { longitude: 139.4849, latitude: 35.3065 },
    view: { heading: 200 },
    appearances: [
      { work: "bunny", eps: [6], scene: "夕暮れの浜での、最後の「海デート」。", video: { key: "bunny6pick2" } },
      { work: "santa", eps: [4], scene: "咲太・国見・双葉が江ノ島大橋の横の砂浜を歩く。" },
    ],
    sources: ["shioricho1", "shioricho2"],
  },
  {
    id: "benten-bridge",
    name: "江の島弁天橋",
    access: "片瀬江ノ島駅から徒歩約6分",
    position: { longitude: 139.48219, latitude: 35.30446 },
    buildings: [
      { id: "brid_fdf2ac4d-af3f-4ea9-a5ae-76a8a00fe7a2" }, // 江の島弁天橋
    ],
    view: { camera: { longitude: 139.4793964, latitude: 35.3100259, height: 374.1 }, angle: { pitch: 61.2, yaw: 202.9 } },
    appearances: [
      { work: "bunny", eps: [5, 6], scene: "咲太と朋絵がデートで江の島へ渡る橋。", video: { key: "bunny5pick2" } },
      { work: "yumemiru", scene: "劇場版『ゆめみる少女』にも登場する。Blu-ray/DVD の描き下ろしイラストで翔子が立つのもここ。" },
      { work: "odekake", scene: "橋の入り口が公式スタンプラリーの地点。" },
    ],
    sources: ["walker2023", "stamp2023", "abema", "toretabi"],
  },
  {
    id: "nakamise",
    name: "江の島弁財天仲見世通り",
    access: "片瀬江ノ島駅から徒歩約10分",
    position: { longitude: 139.48070, latitude: 35.30144 },
    view: { camera: { longitude: 139.4817742, latitude: 35.3037865, height: 112.8 }, angle: { pitch: 69, yaw: 155.3 } },
    appearances: [
      { work: "bunny", eps: [6], scene: "同じ日を繰り返す咲太と朋絵が、4度目のデートで歩く江島神社への参道。", video: { key: "petit" } },
    ],
    sources: ["walker2023"],
  },
  {
    id: "hetsunomiya",
    name: "江島神社 辺津宮（むすびの樹）",
    access: "弁天橋から徒歩約10分（石段を上る）",
    position: { longitude: 139.47954, latitude: 35.30049 },
    buildings: [{ id: "bldg_fa71d805-d9ef-431e-8f72-bdc6b01fd45a", box: [139.4794078, 35.3002355, 139.4797634, 35.3007373] }],
    view: { heading: 250 },
    appearances: [
      { work: "bunny", eps: [6], scene: "長い石段を上り、咲太と朋絵が参拝して絵馬を書く。" },
      { work: "dearfriend", scene: "夜の江島神社。瑞心門や拝殿のカット。" },
    ],
    sources: ["shioricho1", "tianlang", "astral_df"],
  },
  {
    id: "nakatsunomiya",
    name: "江島神社 中津宮広場（ウッドデッキ）",
    access: "江の島島内",
    position: { longitude: 139.4810049, latitude: 35.2994395 },
    view: { camera: { longitude: 139.4790825, latitude: 35.2994281, height: 94.1 }, angle: { pitch: 85.6, yaw: 264 } },
    appearances: [
      { work: "bunny", eps: [6], scene: "江の島デートで朋絵と過ごす場面。長い階段や絵馬を書く場所が描かれる。", video: { key: "bunny6pick3" } },
      { work: "odekake", scene: "公式スタンプラリーの地点。" },
    ],
    sources: ["toretabi", "stamp2023"],
  },
  {
    id: "sea-candle",
    name: "江の島シーキャンドル（江の島の花火）",
    access: "江の島島内（江の島サムエル・コッキング苑）",
    position: { longitude: 139.47848, latitude: 35.29976 },
    buildings: [{ id: "bldg_ef2f29b7-877d-4dc0-967b-77e7b150c616", box: [139.4783285, 35.2994833, 139.478841, 35.2998291] }],
    view: { camera: { longitude: 139.4766758, latitude: 35.3080263, height: 118.6 }, angle: { pitch: 85.9, yaw: 187.2 } },
    appearances: [
      { work: "bunny", eps: [8], scene: "花火の場面。", video: { key: "logical" } },
      { work: "yumemiru", scene: "冬のイルミネーションが描かれる。" },
    ],
    sources: ["toretabi"],
  },
  {
    id: "enoden-enoshima",
    name: "江ノ電 江ノ島駅",
    access: "江ノ電",
    position: { longitude: 139.48754, latitude: 35.31104 },
    buildings: [
      { id: "bldg_ab922356-e1bb-4977-bb1a-f4246782bac9", box: [139.487261, 35.310786, 139.487881, 35.311131] }, // 運輸倉庫施設
      { id: "bldg_bbcc0d10-7c30-4560-a3ff-053db15e585a", box: [139.487493, 35.31084, 139.488015, 35.311155] }, // 運輸倉庫施設
      { id: "bldg_3fabf9f7-6038-40d8-b7ae-305abd332ca7", box: [139.487364, 35.311111, 139.487529, 35.311204] }, // 運輸倉庫施設
    ],
    view: { camera: { longitude: 139.4863298, latitude: 35.3116152, height: 30.1 }, angle: { pitch: 83.8, yaw: 239.1 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "江ノ島駅の線路まわり。第1話などで描かれる。", video: { key: "bunny" } },
    ],
    sources: ["astral2"],
  },
  {
    id: "op-road",
    kind: "scenery",
    name: "オープニングで咲太が走る道（鎌倉高校前〜腰越）",
    access: "鎌倉高校前駅〜腰越駅のあいだ。作中では右に曲がっているが、実際はほぼまっすぐ。",
    approx: true,
    position: { longitude: 139.49700, latitude: 35.30770 },
    view: { heading: 290 },
    appearances: [
      { work: "bunny", eps: [1], scene: "オープニング映像で咲太が腰越方面へ走る道。掲示板や、鎌倉高校前駅の東の線路もオープニングに出てくる。", video: { key: "bunny" } },
    ],
    sources: ["astral2"],
  },
  {
    id: "kamakurakokomae-crossing",
    name: "鎌倉高校前駅そばの踏切",
    access: "鎌倉高校前駅から徒歩約1分。車や歩行者に注意。",
    position: { longitude: 139.50209, latitude: 35.30660 },
    view: { heading: 205 },
    appearances: [
      { work: "bunny", eps: [8], scene: "多くの作品に登場する有名な踏切。", video: { key: "logical" } },
    ],
    sources: ["astral2"],
  },
  {
    id: "kamakurakokomae-st",
    name: "鎌倉高校前駅",
    access: "江ノ電",
    position: { longitude: 139.50071, latitude: 35.30672 },
    buildings: [{ id: "bldg_24e04f92-cc0a-40e6-81b3-9612fda18163", box: [139.500207, 35.3066964, 139.5009122, 35.3067777] }],
    view: { camera: { longitude: 139.5032394, latitude: 35.3057296, height: 79.8 }, angle: { pitch: 76.8, yaw: 62.5 } },
    appearances: [
      { work: "bunny", eps: [9], scene: "のどか（麻衣の姿）が CM を撮影し、咲太が見に来る。", video: { key: "siscon", start: 96 } },
    ],
    sources: ["astral2"],
  },
  {
    id: "katte-fumikiri",
    kind: "scenery",
    name: "七里ヶ浜駅西の遮断機のない踏切と石段",
    access: "七里ヶ浜駅の西、線路沿い（飲食店「花野や」の隣）",
    approx: true,
    position: { longitude: 139.50960, latitude: 35.30640 },
    view: { heading: 270 },
    appearances: [
      { work: "bunny", eps: [1], scene: "線路沿いにある遮断機のない踏切。", video: { key: "bunny" } },
      { work: "bunny", eps: [1], scene: "近くの線路へ下りる石段を咲太が走るカット。" },
      { work: "randoseru", scene: "七里ヶ浜駅西の石段と、併用軌道内の遮断機のない踏切のカット。" },
    ],
    sources: ["astral2", "tianlang", "astral_rando", "rica"],
  },
  {
    id: "shichirigahama-st",
    name: "七里ヶ浜駅",
    access: "江ノ電",
    position: { longitude: 139.5103216, latitude: 35.3062852 },
    buildings: [
      { id: "bldg_c41e468d-7ed2-4872-b559-e7fc5f0c5231", box: [139.50985, 35.306127, 139.510392, 35.306341] }, // 七里ヶ浜駅
    ],
    view: { camera: { longitude: 139.5117557, latitude: 35.3049268, height: 132.4 }, angle: { pitch: 61.7, yaw: 38.8 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "咲太や麻衣が通う峰ヶ原高校の最寄り駅として登場し、登下校の場面で描かれる。", video: { key: "bunny1pick2" } },
      { work: "odekake", scene: "公式スタンプラリーの地点。" },
    ],
    sources: ["abema", "toretabi", "stamp2023"],
  },
  {
    id: "shichirigahama-crossing",
    kind: "scenery",
    name: "七里ヶ浜駅と学校のあいだの踏切",
    access: "七里ヶ浜駅から徒歩すぐ",
    approx: true,
    position: { longitude: 139.51180, latitude: 35.30625 },
    view: { heading: 190 },
    appearances: [
      { work: "bunny", eps: [1], scene: "踏切の手前から海を望むカット。", video: { key: "bunny" } },
      { work: "yumemiru", scene: "踏切で咲太が双葉と話す。" },
      { work: "odekake", scene: "帰り道、麻衣と咲太が踏切で待つ。" },
    ],
    sources: ["astral2", "tianlang_movie", "xckb_yume", "xckb_ode"],
  },
  {
    id: "minegahara",
    name: "峰ヶ原高校のモデル（七里ガ浜高校）",
    access: "七里ヶ浜駅から徒歩約3分。校内には入れません。",
    position: { longitude: 139.51289, latitude: 35.30559 },
    buildings: [
      { id: "bldg_b183534d-db3f-4e42-a95a-ce44ddebe205", box: [139.512254, 35.305262, 139.513663, 35.305789] }, // 県立七里ガ浜高等学校
      { id: "bldg_aa16668d-1ae6-452b-a4e8-52f502d4d4c8", box: [139.511903, 35.305619, 139.512209, 35.305897] }, // 文教厚生施設
      { id: "bldg_7b75a8e9-c75b-47bc-aac2-a440df1ca6ef", box: [139.512018, 35.304973, 139.513314, 35.305519] }, // 文教厚生施設
      { id: "bldg_b745c641-6b8b-42d0-87d5-1378f3abc315", box: [139.51317, 35.30517, 139.513321, 35.305366] }, // 不明
      { id: "bldg_68395217-7dc1-4ce2-a2ba-24c7d5574c9e", box: [139.513632, 35.305104, 139.514146, 35.305632] }, // 文教厚生施設
      { id: "bldg_bc4c536d-9262-4716-ab0b-7ed2973f8767", box: [139.513127, 35.305579, 139.51321, 35.305641] }, // 文教厚生施設
      { id: "bldg_dc8d226e-e4d0-4295-be74-0433ff3d3576", box: [139.513213, 35.305538, 139.513339, 35.30561] }, // 文教厚生施設
    ],
    view: { camera: { longitude: 139.5139918, latitude: 35.3077421, height: 79.4 }, angle: { pitch: 83.9, yaw: 157.9 } },
    appearances: [
      { work: "bunny", eps: [1], scene: "咲太や麻衣が通う峰ヶ原高校。朝の登校の場面や校門が描かれる。", video: { key: "bunny3pick3" } },
      { work: "bunny", eps: [11], scene: "琴美が学校で咲太を待ち伏せする。" },
    ],
    sources: ["astral2"],
  },
  {
    id: "shichirigahama-parking",
    kind: "scenery",
    name: "七里ヶ浜海岸駐車場",
    access: "七里ヶ浜駅から徒歩約4分（行合橋交差点から西へ）",
    approx: true,
    position: { longitude: 139.5117679, latitude: 35.3048441 },
    view: { camera: { longitude: 139.5089055, latitude: 35.3033225, height: 125.8 }, angle: { pitch: 73.3, yaw: -55.6 } },
    appearances: [
      { work: "yumemiru", scene: "翔子との待ち合わせ場所（江ノ島寄り）。" },
      { work: "odekake", scene: "卯月の母の車で到着し、4 人で海を見ながら話す。", video: { key: "odekakeArc", start: 289 } },
      { work: "randoseru", scene: "麻衣の母が待っていて、麻衣が咲太を紹介する。" },
      { work: "dearfriend", scene: "美織のバイト先（駐車場内の Pacific DRIVE-IN）。券売機の前を咲太と美織が歩く。" },
    ],
    sources: ["tianlang_movie", "xckb_yume", "astral_ode", "astral_rando", "rica", "astral_df"],
  },
  {
    id: "yukiai-stairs",
    kind: "scenery",
    name: "行合橋交差点の砂浜への階段",
    access: "七里ヶ浜駅から徒歩約5分（国道134号「行合橋」交差点）",
    // 位置は交差点 (OSM: 35.30531, 139.51055) の海側。階段の正確な位置は未確認
    position: { longitude: 139.5105981, latitude: 35.305208 },
    view: { camera: { longitude: 139.5079506, latitude: 35.3047248, height: 63.8 }, angle: { pitch: 78.4, yaw: -78.6 } },
    appearances: [
      { work: "bunny", eps: [2], scene: "麻衣が母親を砂浜に呼び出す場面。交差点から砂浜へ降りる階段の周りは、作中でたびたび描かれる。", video: { key: "bunny", start: 111 } },
      { work: "bunny", eps: [9], scene: "麻衣の姿になったのどかが、咲太と話す。" },
      { work: "bunny", eps: [11], scene: "かえでの幼なじみ・琴美がかえでと会う。交差点そばのコンビニで、咲太が琴美と話す場面もある。" },
      { work: "yumemiru", scene: "麻衣が事故に遭う未来を見たあと、さまよう咲太がこの階段で翔子と再会する。" },
      { work: "odekake", scene: "4 人で浜へ下りる階段。" },
    ],
    sources: ["astral2", "tianlang", "tianlang_movie", "xckb_ode", "shioricho1"],
  },
  {
    id: "shichirigahama-beach",
    name: "七里ヶ浜海岸",
    access: "七里ヶ浜駅から徒歩すぐ",
    position: { longitude: 139.5093253, latitude: 35.3052705 },
    view: { camera: { longitude: 139.5042989, latitude: 35.3062608, height: 86 }, angle: { pitch: 79, yaw: 247.2 } },
    appearances: [
      { work: "yumemiru", scene: "咲太が翔子と出会う浜辺。", video: { key: "yumemiruArc", start: 5 } },
      { work: "odekake", scene: "卯月の母の車で到着し、4 人で海を見ながら話す。", video: { key: "odekakeArc", start: 289 } },
      { work: "randoseru", scene: "劇場版『ランドセルガール』の冒頭で描かれる。" },
    ],
    sources: ["abema", "toretabi", "astral_ode"],
  },
  {
    id: "tsurugaoka",
    name: "鶴岡八幡宮",
    access: "JR 鎌倉駅から徒歩約10分",
    position: { longitude: 139.5564333, latitude: 35.3260444 },
    buildings: [
      { id: "bldg_c46e20b3-2498-4583-8de1-1b39f8167247", box: [139.556125, 35.325861, 139.556756, 35.326399] }, // 文教厚生施設
      { id: "bldg_69c91218-34f1-4599-894e-2668f7aaa791", box: [139.556549, 35.32588, 139.55672, 35.326098] }, // 文教厚生施設
      { id: "bldg_c5ceb05c-ffdd-4e40-834e-d59b8fa0f053", box: [139.556017, 35.325901, 139.556194, 35.326012] }, // 文教厚生施設
    ],
    view: { camera: { longitude: 139.5562128, latitude: 35.3224207, height: 346.5 }, angle: { pitch: 50, yaw: 0 } },
    appearances: [
      { work: "yumemiru", scene: "世界が作り直されたあと、咲太と麻衣が初詣に来る。" },
      { work: "santa", eps: [10], scene: "若宮大路の二の鳥居の前で、麻衣と紗良が話す（咲太はモンブランの列に並んでいる）。" },
    ],
    sources: ["tianlang_movie", "xckb_yume", "shioricho2", "furaba"],
  },
  {
    id: "komachi",
    name: "鎌倉 小町通り",
    access: "JR 鎌倉駅 東口からすぐ",
    approx: true,
    position: { longitude: 139.5521361, latitude: 35.3211843 },
    view: { camera: { longitude: 139.5504246, latitude: 35.3173105, height: 151 }, angle: { pitch: 70.1, yaw: -12.5 } },
    appearances: [
      { work: "santa", eps: [10], scene: "いなくなった紗良を探して、咲太が小町通りを走る。鎌倉まめやの前で麻衣と会う。" },
    ],
    sources: ["shioricho2", "furaba"],
  },
  {
    id: "hokokuji",
    name: "報国寺（竹の庭）",
    access: "鎌倉駅からバス「浄明寺」下車徒歩約3分",
    position: { longitude: 139.5689, latitude: 35.31952 },
    view: { heading: 140 },
    appearances: [
      { work: "santa", eps: [10], scene: "竹林の中に紗良が立っている。", video: { key: "santa10pick2" } },
    ],
    sources: ["shioricho2", "furaba"],
  },
  {
    id: "terrace-mall",
    name: "テラスモール湘南",
    access: "辻堂駅 直結",
    position: { longitude: 139.44626, latitude: 35.33859 },
    buildings: [
      { id: "bldg_890e491f-5bc0-4f73-8a10-88b3a5844487", box: [139.445204, 35.337298, 139.44687, 35.339687] }, // 商業系複合施設
      { id: "bldg_2c21b231-b233-4222-8372-c949bc139f72", box: [139.446412, 35.337269, 139.44691, 35.338684] }, // 商業系複合施設
      { id: "bldg_6bdab6e1-6083-4ed4-af09-91e9803db3a7", box: [139.446148, 35.337318, 139.446781, 35.338467] }, // 商業系複合施設
    ],
    view: { camera: { longitude: 139.4518062, latitude: 35.3356683, height: 398.5 }, angle: { pitch: 55.9, yaw: -304.6 } },
    appearances: [
      { work: "odekake", scene: "スイートバレットの野外ライブのステージとして登場する。公式スタンプラリーの地点。", video: { key: "odekakeArc", start: 275 } },
    ],
    sources: ["abema", "stamp2023"],
  },
  {
    id: "hamamiyama",
    kind: "scenery",
    name: "浜見山交番前交差点（辻堂海岸入口）",
    access: "辻堂駅から徒歩約20分",
    position: { longitude: 139.45336, latitude: 35.31904 },
    view: { heading: 180 },
    appearances: [
      { work: "odekake", scene: "卯月の母が運転する車が信号待ちし、左に曲がって鵠沼橋を渡り、国道134号で七里ヶ浜へ向かう。" },
    ],
    sources: ["astral_ode", "xckb_ode"],
  },
  {
    id: "chigasaki",
    name: "茅ヶ崎駅 北口",
    access: "JR 東海道線",
    position: { longitude: 139.4067, latitude: 35.3313 },
    view: { heading: 180 },
    appearances: [
      { work: "yumemiru", scene: "麻衣が美容室を紹介し、のどかと花楓を先に帰す。" },
    ],
    sources: ["tianlang_movie", "xckb_yume"],
  },
  {
    id: "yokohama-cu",
    name: "横浜市立大学 金沢八景キャンパス",
    access: "金沢八景駅（藤沢市外）",
    position: { longitude: 139.61794, latitude: 35.33326 },
    view: { heading: 0 },
    appearances: [
      { work: "santa", eps: [1], scene: "大学生になった咲太が通う大学。" },
    ],
    sources: ["abema"],
  },
];

// 番号（ピンと地点一覧）は初出順にする: 作品の放送・公開順 → 話数。
// 同じ作品・同じ話数どうしは、上に書いた順（エリア順）のまま（sort は安定）
{
  const workOrder = Object.keys(WORKS);
  const firstSeen = (spot) => Math.min(...spot.appearances.map((a) =>
    workOrder.indexOf(a.work) * 100 + (a.eps?.length ? Math.min(...a.eps) : 0)));
  // 青（スポット）を先に、灰色（作中の景色、kind: "scenery"）を後に。同じ色の中は初出順
  const isScenery = (spot) => (spot.kind === "scenery" ? 1 : 0);
  SPOTS.sort((a, b) => isScenery(a) - isScenery(b) || firstSeen(a) - firstSeen(b));
}

// 全地点共通の出典
export const COMMON_SOURCES = ["aniplexYT", "official"];
