# عقد الاتصال — سيرفر غرف بطل المعرفة 4.0

- **العنوان:** `https://batal4-room-server.onrender.com`
- **Socket.IO v4** · مكتبة العميل: `<script src="https://batal4-room-server.onrender.com/socket.io/socket.io.js"></script>`
- transports: `websocket` ثم `polling` · CORS مفتوح لأي أصل.
- **المعاينة:** `https://batal4-room-server.onrender.com/game` (صفحة اللعبة الحية + طبقة الشبكة)
- فحص الحالة: `GET /health` → `{ok, rooms, peers, uptime, patches}`

## هوية اللاعب

`peerId` نص عشوائي ثابت لكل تاب/جهاز (اللعبة بتخزنه في `sessionStorage`)، و`name` الاسم الظاهر، و`hero` معرّف الشخصية.
إعادة الدخول بنفس `peerId` خلال ٣ دقايق بترجّع نفس المقعد في الغرفة.

## عميل → سيرفر

| الحدث | الرسالة | الرد (ack) |
| --- | --- | --- |
| `room:create` | `{peerId, name, hero, code?}` | `{ok:true, code:"ABC123", peerId, presence}` — `code` اختياري: لو العميل بعته (٦ حروف/أرقام) السيرفر بيستخدمه زي ما هو؛ لو مش موجود بيولّد كود من `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`. كود مستخدم أو غير صالح → `{ok:false, error}` والسيرفر مش بيغيّر الكود من نفسه |
| `room:join` | `{code, peerId, name, hero}` | `{ok:true, code, peerId, hostPeerId, status, state, presence}` — `state` آخر حالة محفوظة (retained) |
| `state:update` | `{code, peerId, state}` | لا يوجد — **المضيف فقط**؛ غيره يُتجاهل. السيرفر يحفظ الحالة ويبثها للباقي |
| `event:send` | `{code, peerId, event:{type, ...}}` | لا يوجد — يُبث لكل من في الغرفة ما عدا المرسل |
| `room:leave` | `{code, peerId}` | لا يوجد — خروج المضيف يغلق الغرفة |
| `room:close` | `{code, peerId}` | المضيف فقط؛ يبث `room:closed` |
| `room:ping` | `{code, peerId}` | `room:pong {t}` |

**توافق النسخة 3.0:** `room:ready {code,peerId,ready}` → يُبث إيفنت `{type:'READY_TOGGLE', peerId, ready}` · `room:start {code,peerId}` (المضيف فقط) → `{type:'MATCH_START'}` · `match:leave` → `{type:'MATCH_FORFEIT', peerId}`.

## سيرفر → عميل

| الحدث | الشكل |
| --- | --- |
| `room:created` | `{ok, code, peerId, presence}` |
| `room:joined` | `{ok, code, peerId, hostPeerId, status, state, presence}` |
| `room:state` | الحالة كاملة + `msgId` / `senderPeerId` / `sentAt` |
| `room:event` | الإيفنت + `msgId` / `senderPeerId` / `sentAt` |
| `room:presence` | `{code, hostPeerId, status, peers:[{peerId,name,hero,connected}]}` |
| `room:host_status` | `{code, online:false}` — المضيف انقطع |
| `room:closed` | `{code, reason, byPeerId}` |
| `room:error` | `{error}` |

## أخطاء بالعربي (نصّها الحرفي)

- `الغرفة غير موجودة أو انتهت — تأكد من الكود أو اطلب كودًا جديدًا من صاحب الغرفة.`
- `المباراة بدأت بالفعل — انتظر الجولة القادمة.`
- `الغرفة ممتلئة.`
- `المضيف وحده يبدأ المباراة`
- `كود الغرفة لازم يكون ٦ حروف أو أرقام.`
- `الكود ده مستخدم في غرفة شغالة — جرّب كود تاني.`

وفي طبقة العميل (`batalnet-sio.js`): `مفيش اتصال بسيرفر الغرف — تحقق من الإنترنت ثم جرّب تاني.` · `السيرفر ماردّش في الوقت المناسب — جرّب مرة أخرى.` · `السيرفر بيصحّى من النوم… استنى لحظة (ممكن توصل نص دقيقة).`

## حدود

- أقصى ١٦ لاعبًا في الغرفة.
- الغرفة تُحذف بعد ١٠ دقائق بلا أي لاعب متصل.
- المضيف الخارِج بـ`room:leave` يغلق الغرفة للجميع.

## غير مشمول حتى الآن

السؤال والاختيارات ليست أحداث سيرفر: `MATCH_PICK` و`MATCH_ANSWER` و`MATCH_SYNC` تُرسل داخل `event:send` كـ`type`، والتصحيح يحدث على جهاز المضيف. نقل بنك الأسئلة والتصحيح إلى السيرفر عمل منفصل.
