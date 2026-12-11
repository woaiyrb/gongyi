(() => {
  'use strict';

  // 本地规则库：活动是拍摄建议，不是已发生的案例事实或外部视频分析结果。
  const activities = [
    { id: 'future-portrait', audience: 'student', title: '画一件自己想画的东西', interests: ['drawing'], paper: true,
      steps: ['请孩子选择现在想画的题材，用自己顺手的纸笔画一小部分；不规定画未来或职业。', '从侧后方记录选笔、落笔到添一个细节的连续动作，不为补镜头要求重画。', '让孩子指着自己选的一处介绍，顺着画面问用色或画法，不替孩子解释。'],
      prompt: '今天你想画什么？愿意让我看看你从哪一笔开始吗？', fallback: '不想新画时，可邀请展示一张本人同意的旧画；也可以只聊或停止。', duration: '约 8–10 分钟' },
    { id: 'ideal-day', audience: 'student', title: '安排自己的理想一天', interests: ['daily'], stages: ['middle', 'high'],
      steps: ['请孩子从起床、放学或周末任选一个时段。', '用说话、手势或身边物品排出想做的两三件事。', '由孩子选最想分享的一件，追问一个具体细节。'],
      prompt: '如果有一小段由你安排的时间，你最想留给什么？', fallback: '把开放问题换为“想安静待一会儿，还是做件喜欢的事”，允许不回答。', duration: '约 5–8 分钟' },
    { id: 'favorite-object', audience: 'student', title: '介绍一件喜欢的小物', interests: ['daily', 'craft'], quiet: true,
      steps: ['请孩子在手边选一件愿意展示的物品，不进入私人物品收纳处。', '先拍拿起、使用或摆放的动作，让熟悉感建立起来。', '邀请孩子介绍一个喜欢它的理由，接受点头或简短回答。'],
      prompt: '你愿意教我怎么用它，还是说说最喜欢它哪里？', fallback: '不想说时只拍自愿展示的动作，原声留空并记入缺口。', duration: '约 5 分钟' },
    { id: 'interest-demo', audience: 'student', title: '做一回兴趣小老师', interests: ['sport', 'craft', 'music', 'drawing'],
      steps: ['请孩子选一个现在愿意展示的小技能，先确认环境和身体条件。', '由孩子教一个简单步骤，志愿者以画外声音回应。', '记录尝试过程和孩子自己的描述，不要求表演成功。'],
      prompt: '如果只教我一个小窍门，你想从哪一步开始？', fallback: '体力或空间不允许时改为坐着讲解、手势示意或展示工具。', duration: '约 5–8 分钟' },
    { id: 'student-place', audience: 'student', title: '带我看看喜欢的地方', interests: ['sport', 'daily'], outside: true,
      steps: ['由孩子选择经监护人同意、就近且安全的地点，先确认路线。', '边走边拍自然动作，避免门牌、校名和可定位的标识。', '停下来听孩子说喜欢这里的一件小事。'],
      prompt: '这里哪一个小地方，是你最想让我看到的？', fallback: '不愿外出或环境不合适时，改为在室内口述或用物品说明。', duration: '约 8–10 分钟' },
    { id: 'small-choice', audience: 'student', title: '由我来选一个小任务', interests: ['daily'], quiet: true, stages: ['primary'],
      steps: ['给出两项可在原位完成的轻任务，例如介绍物品或演示一个手势。', '让孩子选一项，也可以都不选。', '拍选择和尝试的过程，用一句短问题收尾。'],
      prompt: '你想先给我看一件东西，还是教我一个小动作？', fallback: '对方拒绝时停止互动，改拍获准的环境细节。', duration: '约 3–5 分钟' },
    { id: 'elder-object', audience: 'elder', title: '从一件老物件聊起', interests: ['daily', 'craft'], quiet: true,
      steps: ['由老人选择一件愿意展示的物品，志愿者不要擅自翻找。', '先听老人介绍物品用途，再请其讲一段愿意分享的经历。', '补拍手部和物品细节；对日期、人物关系作待核实记录。'],
      prompt: '这件东西有什么您想讲给我们听的小故事？不方便讲的可以跳过。', fallback: '没有老物件时，改聊一件常用生活用品，不假设其有特殊经历。', duration: '约 8–10 分钟' },
    { id: 'elder-skill', audience: 'elder', title: '听您讲一门熟悉的手艺', interests: ['craft', 'music', 'drawing'],
      steps: ['先询问老人现在是否愿意、是否方便展示熟悉的手艺。', '只演示一小步，必要时坐着讲解，由志愿者代拿物品。', '请老人讲一句自己的经验，拍手部与工具的生活细节。'],
      prompt: '这件事里，有没有一个您想教给年轻人的小窍门？', fallback: '不方便动手时只听讲述，不以完成动作作为拍摄要求。', duration: '约 5–8 分钟' },
    { id: 'elder-memory', audience: 'elder', title: '选择一段愿意分享的经历', interests: ['daily'],
      steps: ['让老人从过去的工作、喜欢的事情或日常生活中自选话题。', '用一个短问题开始，给足停顿，未经允许不追问创伤。', '结束前复述理解，请老人纠正；具体事实留给机构核实。'],
      prompt: '有没有一件您做过、现在回想起来仍愿意讲的小事？', fallback: '记忆模糊或不愿回忆时，转为聊今天想做的事，不补写经历。', duration: '约 8 分钟' },
    { id: 'elder-routine', audience: 'elder', title: '看看日常里一个熟悉的细节', interests: ['daily', 'sport'], quiet: true,
      steps: ['请老人选择一项愿意展示且身体允许的日常活动。', '在原位拍可及的生活物件和动作，由老人决定是否入镜。', '聊一个当前方便或不便之处，具体帮扶需求另行核实。'],
      prompt: '平时做这件事，哪一点让您觉得顺手？有什么希望更方便一些？', fallback: '不方便行动时，只拍老人许可的手边环境，改为口述。', duration: '约 5–8 分钟' },
  ];

  activities.push(
    { id: 'person-skill', audience: 'person', title: '由本人教一小步', interests: ['drawing','sport','craft','music'],
      steps: ['先问本人希望用说话、手势、文字或辅助方式表达；协助者只按本人意愿协助。', '由本人选一项熟悉且愿意分享的做法，先核对活动范围、工具与休息需要。', '只记录本人自选的一小步，不要求完成、重做或展示身体限制。'],
      prompt: '您愿意用自己方便的方式，教我其中一小步吗？', fallback: '可以只讲或指认；需要休息、跳过或停止都可以。', duration: '约 5–8 分钟' },
    { id: 'person-object', audience: 'person', title: '介绍自己选的一件物品', interests: ['daily','craft'], quiet: true,
      steps: ['请本人选一件已经有、愿意展示的物品，不代替本人翻找或决定。', '在本人允许的位置记录用途或细节，不移动辅助器具或身体来迁就镜头。', '顺着本人表达追问一个细节，沟通方式和等待时间由本人决定。'],
      prompt: '您想让我先了解它哪里？可以讲、指给我看，或用您方便的方式表达。', fallback: '没有实物可只聊接触经历；不拍空物件来证明短缺。', duration: '约 5 分钟' },
    { id: 'person-routine', audience: 'person', title: '记录本人选择的日常片刻', interests: ['daily','sport'], quiet: true,
      steps: ['先问本人今天愿意分享哪一段日常，不预设需要帮助或不能做什么。', '按已确认的场地和行动范围记录自然过程，协助方式先问本人。', '聊一个当前顺手或希望更方便的细节，不要求重演困难。'],
      prompt: '今天有什么您愿意分享的日常小事？怎么记录让您更舒服？', fallback: '活动范围或意愿未确认时原位交流，也可以不拍。', duration: '约 5–8 分钟' }
  );

  // 追问只探索本人选择，不预设经历、情绪或答案。
  const conversations = {
    'future-portrait': ['先问：“这张画里，你想先给我看哪一处？”', '沿着所指细节问：“这一笔或这个颜色是怎么选的？”', '再问：“下次还想试着画什么？现在的纸笔有没有哪一点用着不顺手？”没有提到困难就不预设缺画材。'],
    'ideal-day': ['先问：“你想把哪段时间留给自己？”', '顺着选择问：“那时你会在哪里、做什么？最期待哪个细节？”', '再问：“现在有没有一小部分能试试？如果还没想好，也没关系。”'],
    'favorite-object': ['先请对方教用法：“我第一次看到，你愿意从哪一步教我？”', '再问：“最近一次用它，是在做什么？”', '最后可问：“你希望大家了解它的哪一点？”物品来源不清楚时不推断家庭情况。'],
    'interest-demo': ['先说：“你来定今天教什么，我跟着学一小步。”', '尝试后问：“新手最容易在哪一步弄错？你是怎么发现的？”', '再问：“你还想试哪种玩法？”不要让孩子为了镜头反复完成高难动作。'],
    'student-place': ['先让孩子决定：“到这里以后，第一件想给我看的是什么？”', '停下来问：“上次你在这里做了什么？”', '再问：“如果只录一个小画面，你希望录哪里？”不记录可定位路线。'],
    'small-choice': ['先给真实选择：“看一件物品，还是教一个动作？也可以都不选。”', '对方选择后只问：“先做哪一步？”', '做完再问：“你想继续，还是到这里就好？”不把点头解读为特定情绪。'],
    'elder-object': ['先听用途：“您平时怎样用它？”', '顺着本人愿意讲的部分问：“您刚才提到的那次，当时在做什么？”', '复述确认：“我理解的是……对吗？”具体年代记为待核实，不追问丧失或创伤。'],
    'elder-skill': ['先问：“如果只教我一小步，您想选哪一步？”', '观察后问：“刚才这个动作，有什么讲究？”', '再问：“您希望别人记住这门手艺的什么？”累了便停止，不要求完成整件作品。'],
    'elder-memory': ['先请本人选话题：“工作、爱好、平常生活，您想从哪件事讲起？”', '用本人刚说的话追问：“您说那件事记得很清楚，哪个细节最想讲？”', '最后确认：“这些内容里，有哪些可以用，哪些希望只留在这次聊天？”'],
    'elder-routine': ['先问：“今天哪件日常小事方便给我们看看？”', '观察后问：“通常您会怎么安排这一步？”', '如本人提到不便，再问：“希望哪一点更方便？”不要事先要求展示困难。'],
  };

  const labels = {
    audience: { student: '助学', elder: '助老', disability: '助残', general: '公益项目' },
    stage: { unknown: '就读阶段待确认', primary: '小学阶段', middle: '初中阶段', high: '高中阶段' },
    interest: { unknown: '待本人选择', drawing: '绘画', sport: '运动', craft: '手工', music: '音乐', daily: '日常生活', other: '其他兴趣' },
  };
  // 具体原文决定本次话题；类别只作提示，否定、家人和过去的描述不作为当前兴趣。
  function interestContext(profile = {}) {
    const raw = typeof profile?.background === 'string' ? profile.background.trim() : '';
    const specific = typeof profile?.interestText === 'string' ? profile.interestText.trim() : '';
    const selection = Object.hasOwn(labels.interest, profile?.interest) ? profile.interest : 'unknown';
    const clauses = raw.split(/[，。；;\n！？!?]/);
    const words = { drawing: /画画|绘画|素描|水彩|画(?:身边的)?植物|画小猫/, sport: /打篮球|踢足球|打羽毛球|运动/, craft: /手工|手作|手艺|编织|剪纸/, music: /唱歌|音乐|弹琴|弹吉他/, daily: /日常生活/ };
    const found = [], topics = [];
    for (const clause of clauses) {
      if (/不喜欢|不爱|没兴趣|无兴趣|不会|不擅长|待确认|听说|可能|也许|以前|曾经|过去|想让|希望.*(?:学|喜欢)|妈妈|爸爸|父亲|母亲|爷爷|奶奶|哥哥|姐姐|弟弟|妹妹|家人/.test(clause)) continue;
      if (!/(?:喜欢|爱好|热爱|兴趣|痴迷|擅长|平时|经常)/.test(clause)) continue;
      topics.push(clause.trim());
      for (const [value, pattern] of Object.entries(words)) if (pattern.test(clause)) found.push({ value, source: 'background', evidence: clause.trim() });
    }
    // Category hints are optional. Raw input survives even when no safe topic can be inferred.
    const category = new Set(found.map(item => item.value)).size === 1 ? found[0] : null;
    const selected = !['unknown', 'other'].includes(selection);
    const bareTopic = raw.length <= 40 && !/[，。；;\n！？!?]|不|没|待|家人|妈妈|爸爸|以前|曾经|可能|希望|孩子|老人|困难|家境/.test(raw) ? raw : '';
    const backgroundTopic = topics.join('；') || bareTopic;
    const topic = (specific || backgroundTopic || (selected ? labels.interest[selection] : '')).slice(0, 120);
    const specificCategories = Object.entries(words).filter(([,pattern]) => pattern.test(specific)).map(([value]) => value);
    const textCategory = specific ? (specificCategories.length === 1 ? specificCategories[0] : null) : category?.value;
    const value = specific ? textCategory || 'other' : backgroundTopic ? textCategory || 'unknown' : selected ? selection : selection === 'other' ? 'other' : 'unknown';
    const needsTopicConfirmation = selected && !!(specific || backgroundTopic) && textCategory !== selection;
    return { value, selection, state: !['unknown','other'].includes(value) ? 'classified' : raw || specific || selection === 'other' ? 'unclassified' : 'missing',
      source: specific ? 'text' : backgroundTopic ? 'background' : selected ? 'selection' : raw ? 'background' : 'unknown', topic, raw,
      evidence: specific || category?.evidence || topics.join('；'), backgroundTopics: topics, needsTopicConfirmation };
  }
  function interestSummary(context) {
    if (context.state === 'missing') return '兴趣尚未填写，可先请本人选一个愿意分享的话题。';
    if (!context.topic) return '资料已记录，先问本人愿意分享什么。';
    const choice = context.selection === 'drawing' ? '画画' : labels.interest[context.selection];
    if (context.needsTopicConfirmation) return `页面选了“${choice}”，您写了“${context.topic}”，这次按“${context.topic}”准备。`;
    return context.source === 'background' ? `从背景里记下了“${context.topic}”，本次围绕它准备。` : `本次围绕“${context.topic}”准备。`;
  }
  function conditionContext(profile = {}) {
    const notes = typeof profile.conditions === 'string' ? profile.conditions.trim() : '';
    let resources = ['unknown', 'basic', 'paper'].includes(profile.resources) ? profile.resources : 'unknown';
    let mobility = ['unknown', 'free', 'home', 'seated'].includes(profile.mobility) ? profile.mobility : 'unknown';
    const confirmed = notes.split(/[，。；;\n]/).filter(clause => /(?:有|备齐|备有|带了|提供|齐全|齐备)/.test(clause) && !/如果|要是|可能|没|不|无|未|待|想|可带/.test(clause)).join(' ');
    // Free text can tighten a restriction. Only an explicit supply statement confirms paper.
    if (/没有纸|无纸笔|没带纸笔|不提供纸笔|纸笔(?:未|待确认|不齐)|纸(?:张)?待确认|笔待确认/.test(notes)) resources = 'unknown';
    else if (resources === 'unknown' && /纸|画本|速写本/.test(confirmed) && /笔/.test(confirmed)) resources = 'paper';
    if (/只能坐|全程坐|不能起身|无法起身/.test(notes)) mobility = 'seated';
    else if (mobility === 'free' && /只能室内|仅限室内|不能外出|无法外出/.test(notes)) mobility = 'home';
    return { resources, mobility, notes };
  }
  const normalize = profile => {
    const input = profile && typeof profile === 'object' ? profile : {};
    const pick = (key, allowed, fallback) => allowed.includes(input[key]) ? input[key] : fallback;
    const text = key => typeof input[key] === 'string' ? input[key].trim().slice(0, 1600) : '';
    return {
      audience: pick('audience', ['student', 'elder', 'disability', 'general'], 'student'),
      ageGroup: pick('ageGroup', ['unknown', 'minor', 'adult'], 'unknown'),
      projectName: text('projectName').slice(0, 60),
      stage: pick('stage', Object.keys(labels.stage), 'unknown'),
      temperament: pick('temperament', ['quiet', 'outgoing', 'unknown'], 'unknown'),
      interest: interestContext(input).value,
      interestText: text('interestText'),
      mobility: conditionContext(input).mobility,
      resources: conditionContext(input).resources,
      history: pick('history', ['none', 'available'], 'none'),
      province: text('province'), background: text('background'), reference: text('reference'), conditions: text('conditions'),
    };
  };

  function recommend(profile) {
    const p = normalize(profile);
    const interest = interestContext(profile);
    return activities
      .filter(activity => activity.audience === (['student','elder'].includes(p.audience) ? p.audience : 'person') && (!activity.stages || activity.stages.includes(p.stage) || (p.stage === 'unknown' && activity.id === 'small-choice')) && (!activity.paper || (p.resources === 'paper' && (!interest.topic || p.interest === 'drawing'))) && (!activity.outside || p.mobility === 'free'))
      .map((activity, index) => {
        const openTopic = interest.topic && interest.state === 'unclassified';
        const interestMatch = (!openTopic && activity.interests.includes(p.interest)) || (openTopic && ['interest-demo', 'elder-skill', 'person-skill'].includes(activity.id));
        const stageMatch = activity.stages?.includes(p.stage);
        const quietMatch = activity.quiet && p.temperament === 'quiet';
        const reasons = {
          'future-portrait': '已确认有纸笔，可以连着记录落笔和添细节的过程。',
          'ideal-day': '从一个时段聊起，让本人安排想做的两三件事。',
          'favorite-object': quietMatch ? '先拿起或使用一件物品，再开口介绍，减少表达压力。' : '从一件自愿展示的现有物品聊起，不急着问经历。',
          'interest-demo': quietMatch ? '可以先做一小步再讲，减少表达压力。' : '由本人教一小步，便于连续拍下动作和讲解。',
          'student-place': '由本人选择就近的安全地点，边看边聊一个细节。',
          'small-choice': '一次给两项轻任务让本人选，也可以都不选。',
          'elder-object': '从物品用途慢慢聊到自愿分享的经历，不翻找私人物品。',
          'elder-skill': '只讲或做一小步，记录手部细节，累了就停止。',
          'elder-memory': '先听本人选一件想讲的小事，再顺着原话问细节。',
          'elder-routine': '从手边熟悉的日常动作开始，不为镜头重演照护。',
          'person-skill': '本人决定分享什么、怎样表达，先确认工具和协助方式。',
          'person-object': '从已有物品的用途和细节开口，接受多种表达方式。',
          'person-routine': '从自选日常理解本人，按现场条件安排，不预设能力。',
        };
        const steps = [...activity.steps];
        if (p.mobility === 'seated') steps.unshift('先确认坐姿舒适；全程原位进行，不要求起身或运动，物品由志愿者递到手边。');
        else if (p.mobility === 'home') steps.unshift('把活动范围限定在室内，先确认物品和动作条件。');
        else if (p.mobility === 'unknown') steps.unshift('先询问舒适的活动范围；确认前仅在原位交流或指认，不要求走动或演示体力动作。');
        if (p.temperament === 'quiet') steps.unshift('先陪伴观察，提供两个可选话题；允许沉默、指认或不参加。');
        if (activity.id === 'interest-demo') steps.push(interest.topic ? `以“${interest.topic}”为待确认话题；只有对方愿意且现场条件允许时才演示。` : '先请本人选择愿意教的一件小事；没有想法可换聊天，不预设特长。');
        if (p.audience === 'student') steps.push(p.stage === 'unknown' ? '先确认当前就读阶段，再调整问题难度；先问具体的小事，不预设升学或职业目标。' : p.stage === 'primary'
          ? '小学阶段一次只说一个短问题，先问眼前具体事物；不连续追问“为什么”，不催着说完整句。'
          : p.stage === 'middle' ? '初中阶段先问愿不愿意聊，让孩子选择展示内容；避免当众比较成绩、贴性格标签。'
          : '高中阶段把对方当共同创作者，先商量要表达什么和不想公开什么；不预设升学与职业答案。');
        const drawing = !openTopic && p.interest === 'drawing' && ['interest-demo', 'elder-skill'].includes(activity.id);
        const topicInteraction = openTopic && ['interest-demo', 'elder-skill', 'person-skill'].includes(activity.id);
        return {
          ...activity, steps, questions: conversations[activity.id] ? [...conversations[activity.id]] : ['您想先给我看哪一处？', '刚才这一步，您通常怎么做？', '现在这样顺手吗，有没有希望更方便的地方？也可以不谈。'], reason: reasons[activity.id],
          ...(topicInteraction ? {
            questions: [`“关于${interest.topic}，今天愿意给我看哪一小步？也可以只讲。”`, '“刚才选的这一处，你通常怎么做？”', '“用到的东西有什么不顺手？没有也没关系。”'],
            fallback: '物品、空间或意愿未确认时只口述；不要求准备道具、起身或完成作品。',
          } : {}),
          ...(drawing ? {
            title: p.resources === 'paper' ? '教我画一笔，或讲讲一张画' : '从一张愿意分享的画聊起',
            steps: [...steps, p.resources === 'paper' ? '本人愿意时，用顺手的纸笔示范一笔；镜头记录笔尖、手和画面变化。' : '纸笔未确认时不安排作画；先问是否有愿意展示的旧作品，没有就只聊想画的题材。', '请本人指认画里一处细节，讲讲用色或画法；不要求画完整张。'],
            questions: ['“如果只讲一处，你想选画里的哪里？”', '“这里的颜色或线条，你是怎么决定的？”', '“还有什么想试着画的？现在用的工具顺手吗？”'],
            fallback: '没有作品或不愿展示时只聊天；纸笔、意愿未确认前不要求作画。',
          } : {}),
          prompt: `${topicInteraction ? `关于${interest.topic}，愿意选一小步给我讲讲吗？不用演示也可以。` : drawing ? '有一张愿意分享的画吗？没有也可以只聊想画什么。' : activity.prompt}${p.temperament === 'quiet' ? ' 可以先指给我看，不用马上回答。' : ''}`,
          score: (interestMatch ? 8 : 0) + (quietMatch ? 4 : 0) + (stageMatch ? 2 : 0), order: index,
        };
      })
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, 3)
      .map(({ score, order, ...activity }) => activity);
  }

  function buildPlan(profile, activityId) {
    const p = normalize(profile);
    const interest = interestContext(profile);
    const candidates = recommend(profile);
    // 只接受当前条件下的推荐，过期或伪造的选项不会绕过行动与资源限制。
    const activity = candidates.find(item => item.id === activityId) || candidates[0];
    const person = p.audience === 'student' ? '孩子' : p.audience === 'elder' ? '老人' : '本人';
    const source = '本地互动规则库 · 待现场执行';
    const gaps = [];
    const preflight = p.audience === 'student' ? [
      '先向机构核对资料日期与当前就读阶段：原资料提到的升学是否已发生？不要按出生日期自行推算。',
      '问本人：“平常要做的事以外，有哪件事是你想留时间做的？”从个人选择寻找互动，不把照护、成绩或家庭困难当作兴趣。',
      '向照护人确认合适时段、是否会打扰家人休息；本人和同住家人的出镜范围分别确认。',
      '请机构区分孩子自身情况与家人情况；家人患病、行动不便不代表孩子也有同样限制。',
    ] : p.audience === 'elder' ? [
      '问本人：“您想先讲过去的一件事，还是现在的一件日常小事？”经历、手艺和老物件都由本人选择，不预设故事。',
      '问：“在哪里聊天最舒服？哪些位置和动作不方便？”确认之前先原位交流，不要求走动展示困难。',
      '向机构确认居住条件和帮扶进展是否仍与资料一致；待实施的修缮或帮助不能写成已改善。',
      '生活环境只拍获准部分；不为了表现不便安排本人重走危险路线或重复费力动作。',
    ] : [
      '先问本人愿意分享什么，支持其选择的口语、文字、手势或辅助沟通方式；不要由陪同者代答。',
      '分别确认年龄与授权、舒适活动范围、沟通与休息需要；助残类别不代表未成年、不能走动或不能自主决定。',
      '需要协助时先询问本人；不擅自移动轮椅、助行器或其他辅助器具，不要求演示障碍或反复完成动作。',
      '本人和陪同者的出镜意愿分别确认，允许跳过、休息和停止。',
    ];
    if (interest.state !== 'classified') preflight.push(`${interestSummary(interest)}；先请本人确认愿意聊或展示的内容，也可以暂不参加。`);
    if (p.resources === 'unknown') preflight.push('提前问清纸笔和可展示物品是否方便取得；不因设计活动给家庭增加采购负担。');
    if (p.audience === 'student' && p.stage === 'unknown') gaps.push('当前就读阶段待确认，不能按原资料年份推算。');
    if (interest.state === 'missing') gaps.push('兴趣尚未填写，需要由本人选择愿意分享的话题。');
    else if (interest.state === 'unclassified') gaps.push('原文已保留；现场确认本人愿意分享的具体一小步，不要求先归入类别。');
    if (p.temperament === 'unknown') gaps.push('表达习惯未确认，不将资料评价等同于镜头前表现。');
    if (p.mobility === 'unknown') gaps.push('活动范围与舒适程度待确认，暂不安排外出或体力活动。');
    if (p.resources === 'unknown') gaps.push('现场道具待确认，不代表已经确认缺少纸笔。');
    if (!p.background) gaps.push('家庭背景尚未补充；由机构补充脱敏事实并核实具体需求。');
    else gaps.push('家庭背景为人工输入，拍摄前由机构核实；不据此推断病情、金额或帮助成效。');
    gaps.push('现场确认当事人意愿及机构要求的拍摄授权；涉及未成年人同时确认监护人授权。');
    gaps.push('尚无本次实际拍摄素材；画面、原声和可用片段须拍摄后人工筛选。');
    if (p.history === 'none') gaps.push('尚无救助前后记录，不制作前后变化或成长成效结论。');
    else gaps.push('历史记录已标为可提供，仍需逐条核对时间、授权与可比性，不能仅凭勾选认定成效。');
    if (p.reference) gaps.push('参考方法由用户手动记录，来源与适用性待核验；不代表已抓取或验证爆款视频。');
    const framing = p.mobility === 'seated' ? '固定机位中景；全程坐姿' : p.mobility === 'home' ? '室内中景；无需外出' : p.mobility === 'unknown' ? '固定中景；活动范围待确认，先原位交流' : '中景；安全范围内自然活动';
    const shots = [
      { id: 'setting', title: '先交代一个生活场景', framing: '全景或中远景；固定机位', action: '选择经同意的日常环境，稳定拍摄；避开门牌、证件、校名等可识别细节。', prompt: '这里可以拍吗？有哪些地方希望我们避开？', duration: '稳定 8–10 秒', source: '现场观察 · 待同意与核实' },
      { id: 'activity', title: activity.title, framing, action: activity.steps.join(' '), prompt: activity.prompt, duration: activity.duration, source },
      { id: 'detail', title: '补一组属于这个人的细节', framing: '近景与特写；每个镜头单独录', action: p.audience === 'student' ? '在孩子同意后，拍手部动作、兴趣物品或作品细节；让孩子决定展示什么。' : p.audience === 'elder' ? '在老人同意后，拍老物件、手部动作或手边居住环境；不人为摆出困境。' : '按本人选择拍物品、作品或自愿展示的过程；机位和协助先征询，不用身体限制替代人物特点。', prompt: '哪一个细节是您／你想让大家看到的？', duration: '每个细节 8–10 秒', source },
      { id: 'voice', title: `留下${person}自己的声音`, framing: '平视中近景或获准的画外音', action: '志愿者在画外一次问一个短问题，等待完整回应；不诱导情绪，不替对方总结人生。对方不愿回答即可跳过。', prompt: activity.prompt, duration: '保留完整回答及前后各 3 秒', source: '当事人自愿原声 · 待录制，不预写答案' },
      { id: 'need', title: '把真实需要留给机构核实', framing: '获准的生活细节或访谈中景', action: p.background ? `资料摘记（仅供核对）：${p.background}。先核对再决定是否拍摄；不直接当作旁白事实。` : '资料不足时只记待核实问题，不追问隐私或补写困难情节。', prompt: '有没有一件当前希望更方便的小事？不方便谈的可以跳过。', duration: '完整记录，不追问敏感细节', source: '人工脱敏家庭资料 · 待机构核实' },
      { id: 'close', title: '用一件正在做的事收尾', framing: '中景加细节；志愿者少入镜', action: '记录对方自愿继续的小动作，补录环境声。结束前确认是否有不希望使用的片段，不要求感谢或表态。', prompt: '今天有没有哪段内容希望我们不要用？', duration: '动作 8–10 秒，环境声约 15 秒', source: '现场意愿确认 · 待执行' },
    ];
    const drawing = p.interest === 'drawing' && ['future-portrait', 'interest-demo', 'elder-skill', 'favorite-object', 'elder-object', 'small-choice'].includes(activity.id);
    const materials = drawing ? [
      p.resources === 'paper' ? '现场已填有纸笔：核对本人常用的纸、笔和橡皮是否顺手；不要求额外购买专业画材。' : '提前确认：有没有常用纸笔或愿意展示的旧画；尚未确认时不安排现场作画。',
      '向本人确认：是否愿意展示一张旧作品、哪一页可以拍；遮住姓名、学校和落款等识别信息。',
      '现场确认：选一处本人坐着舒服、光线适合的位置，画纸可放稳；不要求家庭布置专用画室。',
      '志愿者携带：充好电并留足空间的手机、支架（可选）；先试录笔尖和说话声。',
      '帮扶需要待核实：具体哪种纸笔用着不便、需要什么规格和数量；没有本人或机构确认就不写“缺画材”，不承诺捐赠。',
    ] : [
      '志愿者携带：充好电并留足空间的手机；先试录并回放人声。',
      '提前确认：本人愿意展示的物品及可用范围；未确认的道具不作为开始互动的前提。',
      '帮扶需要待核实：请本人说一件当前希望更方便的事，再由机构确认所需物品、规格和数量；不凭背景推断缺什么。',
    ];
    if (p.conditions) materials.unshift(`现场自定义条件（待核实）：${p.conditions}。按现有条件安排，不能使用的物品不安排入镜；未确认项先问清。`);
    if (!drawing && interest.topic && interest.state === 'unclassified') {
      materials.push(`围绕“${interest.topic}”向本人确认：愿意展示的一项现有物品或成果、使用方式及可拍范围；没有实物可只讲，不推定已有设备或工具。`);
      preflight.unshift(`先确认“${interest.topic}”是不是这次愿意分享的话题，再选已有物品和一小步；具体设备、动作与需要按原文交给 AI 设计。本地规则仅供临时组织。`);
      shots[0] = {...shots[0], title: `“${interest.topic}”的日常位置`, action: `在允许的活动范围内，请本人指认平时接触“${interest.topic}”的位置；获准后从侧面中景记录位置与手边物品，没有可拍位置则跳过，不另行布置。`};
      shots[2] = {...shots[2], title: `“${interest.topic}”的一处细节`, action: `如本人愿意且物品已确认，从侧上方近景拍其指向的一处“${interest.topic}”相关细节，再固定特写记录一次自然操作；不要求重演，无物品则只录本人讲解。`, prompt: '你刚选的这一处，哪里最想让我看清楚？'};
      shots[3] = {...shots[3], prompt: `关于${interest.topic}，刚才那一小步你是怎么做的？`};
      shots[4] = {...shots[4], action: `围绕“${interest.topic}”先问现有物品和做法是否顺手；获准后在原位近景拍本人指出的实际使用状态，记录希望调整的规格与数量交机构核实；不推断短缺、不承诺提供。`, prompt: `做${interest.topic}时，有没有什么用着不方便？现在这样也可以吗？`};
      shots[5] = {...shots[5], action: `由本人选择一处与“${interest.topic}”相关且愿意留下的画面，原位固定记录8–10秒；没有画面则录获准的环境声，确认哪些内容不要使用。`};
    }
    if (drawing) {
      preflight.unshift('围绕画画先问：想画什么、可否拍手和作品、纸笔是否顺手？题材由本人选，不把绘画兴趣等同于职业梦想。');
      shots[0] = { ...shots[0], title: '先拍画画的位置', action: '获准后拍本人选定的桌面或手边画画位置，中远景稳定记录人与纸面的位置关系；避开门牌、学校标识和画纸姓名。不为镜头另摆“困难环境”。' };
      shots[2] = { ...shots[2], title: '笔尖、手和画面，各留一个细节', action: p.resources === 'paper' ? '本人愿意作画时：①侧面近景拍握笔的手；②轻侧俯拍笔尖落在纸上的线条；③平行纸面拍本人选的一处颜色或线条。每段稳定8–10秒，不挡光、不碰手、不要求重画；只展示旧画时拍其指认细节。' : '只在有旧作品且同意展示时，拍手指指认的一处线条、颜色和画面局部，各稳定8–10秒；没有作品就口述，不把纸笔当作已备齐。', prompt: '画里的哪一处可以拍近一点？这条线或这个颜色是怎么选的？' };
      shots[3] = { ...shots[3], title: '听本人讲画里的一个选择', action: '志愿者在画外一次只问一个问题；镜头拍本人同意的作品局部或平视中近景，保留指画和讲解的完整原声。不代写“梦想成为画家”。', prompt: '你刚指的这一处，最想让别人看到什么？下次还想试着画什么？' };
      shots[4] = { ...shots[4], title: '问清画画时实际需要什么', action: `${shots[4].action} 如本人愿意，问常用纸笔哪里不顺手、希望补充什么，记下规格和数量交机构核实。仅在许可下拍相关物品的实际状态；不安排展示空笔盒，不凭磨损认定贫困。`, prompt: '平时用哪些纸和笔？有没有什么用着不顺手？希望换什么，还是现在这样就好？' };
      shots[5] = { ...shots[5], title: '用本人选择的画面收尾', action: '邀请本人选择一处愿意留下的画面，稳定拍8–10秒；如果本人继续画，就自然记录，不为结尾要求补画。单独录约15秒安静环境声，离开前确认不希望使用的画和原声。' };
    }
    return {
      title: `${p.projectName || labels.audience[p.audience]}拍摄清单 · ${activity.title}`,
      summary: `${p.audience === 'student' ? labels.stage[p.stage] : p.projectName || labels.audience[p.audience]}；${interestSummary(interest)}${p.province ? `地区仅记录为：${p.province}。` : ''}本清单是拍摄计划，所有人物事实与画面均待核实、录制和人工审核。`,
      activity, shots, gaps, preflight, materials,
      questions: activity.questions,
      qualityChecks: [
        '收音先试：录 10 秒并回放确认人声清楚。选择安静处，镜头外少插话；风大时换到避风处，避免手指挡住麦克风。',
        '对焦与光线：擦净镜头，轻点人物面部对焦；让窗光从前侧照来，避免人物背后亮窗变黑脸。',
        '稳定画面：双手持机、手肘贴身；不边走边变焦。一个动作分别留中景和细节，改变景别后稳定再录。',
        '留足剪辑余量：动作镜头通常稳定 8–10 秒，开头结尾各停 3 秒；回答没说完不切断，也不要求重演情绪。',
        '离场回放：至少有一个生活环境、一个完整行动、两处人物细节、一段自愿原声。缺项记原因，不把沉默或拒绝当成失败。',
        '画面范围：检查门牌、学校标识、证件、病历和聊天通知；按机构约定记录可用范围，不以拍到等同于可以公开。',
      ],
      handoff: [
        '素材命名用“案例代号_镜头编号_序号”，例如 CASE01_03_01.mp4；不用姓名、身份证或完整住址。保留原始文件，不只发压缩过的聊天视频。',
        '每条登记：文件名｜镜头编号｜内容一句话｜原声时间点｜画面/声音问题｜使用范围。写“00:12–00:28：本人讲物品用法”，不要直接认定为已核实事实。',
        '可用性先分为“建议选用 / 需处理 / 不使用”，写清理由：声音清楚、逆光待调、未获使用同意等；最终由剪辑师回放确认。',
        '剪辑顺序建议：人物自己的一个动作进入 → 原声介绍兴趣或经历 → 生活细节补充语境 → 已核实的需求与机构行动。没有历史对照时不剪成前后改善。',
        '把本清单的已拍项和待补项一起交付；字幕依实际原声整理，听不清标待确认。募捐信息和结尾行动号召使用机构审核后的内容。',
      ],
      followup: p.history === 'available'
        ? '先核实已有记录的时间、授权和实际内容；若适合对照，再由机构确定回访问题。只描述有材料支撑的变化，无法确认的保持待核实。'
        : '如机构后续决定回访，可征得同意后记录同一兴趣或生活话题的新想法与状态；本次仅保留回访问题，不生成“已改善”或“已成长”的结论。',
    };
  }

  globalThis.ShootingGuide = { recommend, buildPlan, activities, labels, interestContext, interestSummary, conditionContext };
})();
