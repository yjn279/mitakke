/**
 * The fixed list of broad topics: the single definition. Each item gets exactly one.
 * The order is part of the definition: the model's choice depends on it (歴史 last keeps works, people and places out of 歴史).
 * `hint` is shown to the model only; `name` is what is saved and drawn.
 */
import type { TopicDef } from './model';

export const TOPICS: readonly TopicDef[] = [
  { name: '料理・グルメ', hint: 'レシピ・食べ歩き・店・お菓子・パン・食材' },
  { name: '音楽', hint: '曲・歌手・バンド' },
  { name: 'スポーツ', hint: '野球・サッカー・テニス・スキーなど全ての競技と選手（選手の私的な報告もその競技へ）' },
  { name: '健康・運動', hint: 'ランニング・ヨガ・筋トレ・食事管理（競技や選手の話題はスポーツ）' },
  { name: 'AI・テクノロジー', hint: '生成AI・ChatGPT・Claude・プログラミング・ガジェット・IT・アプリやWebの開発' },
  { name: '美術・デザイン', hint: '絵画・浮世絵・版画・写真・グラフィック・UI/UXデザインと、その作品や作者' },
  { name: '旅行', hint: '観光・旅先・宿・交通' },
  { name: '自然・アウトドア', hint: '山・火山・国立公園・気候・キャンプ・動物や植物' },
  { name: 'お金・経済', hint: '投資・家計・経済・ビジネス・企業' },
  { name: '仕事・キャリア', hint: '働き方・転職・起業・仕事術・マネジメント' },
  { name: '映画・ドラマ・お笑い', hint: '映像作品・芸人' },
  { name: '本・読書', hint: '書籍・小説・読書' },
  { name: 'アニメ・漫画', hint: 'アニメ・漫画作品' },
  { name: 'ゲーム', hint: 'ビデオゲーム・ボードゲーム' },
  { name: '日本文化', hint: '伝統・祭り・和の暮らし・日本の習慣' },
  { name: '宇宙・科学', hint: '惑星・探査機・NASA・天文・科学研究。宇宙の話題でないページは選ばない' },
  { name: '教育・学習', hint: '勉強法・講座・学校・スキルの習得' },
  { name: 'ファッション・美容', hint: '服・コスメ・スキンケア・ヘアスタイル' },
  { name: '暮らし・家族', hint: '住まい・家事・インテリア・育児・家族' },
  { name: '車・バイク', hint: '自動車・バイク・乗り物' },
  { name: '社会・ニュース', hint: '報道・政策・選挙・法律・社会問題。有名人の私的な話題は含めない（その人の分野へ）' },
  { name: '歴史', hint: '過去の出来事や時代そのものが主題のとき（戦争・政権・年表）。作品・人物・場所・自然・科学のページは歴史にせず、その分野にする' },
];
