# 🎲 快速掷骰

<nav class="tool-links" aria-label="跑团工具"><a href="#/gm-screen">开团速查</a><a href="#/typechart">属性相克</a><a href="#/09-moves?id=招式列表">招式查询</a></nav>

<div class="dice-roller" id="diceRoller">
  <div class="tool-switch dr-modes" role="group" aria-label="掷骰模式">
    <button type="button" data-mode="check" aria-pressed="true">普通判定</button>
    <button type="button" data-mode="damage" aria-pressed="false">伤害骰</button>
    <button type="button" data-mode="chance" aria-pressed="false">概率骰</button>
    <button type="button" data-mode="initiative" aria-pressed="false">先攻骰</button>
  </div>
  <div class="dr-desk">
    <div class="dr-settings">
      <div class="dr-controls">
        <label for="drCount">骰池</label>
        <button class="dr-step" type="button" data-step="-1" aria-label="减少一颗">−</button>
        <input id="drCount" type="number" min="1" max="30" value="5" inputmode="numeric" aria-label="骰子数量">
        <button class="dr-step" type="button" data-step="1" aria-label="增加一颗">+</button>
      </div>
      <div class="dr-presets" role="group" aria-label="常用骰池">
        <button type="button" data-pool="3">3D6</button>
        <button type="button" data-pool="5">5D6</button>
        <button type="button" data-pool="8">8D6</button>
        <button type="button" data-pool="10">10D6</button>
      </div>
      <div data-settings="check">
        <div class="dr-field"><label for="drTarget">所需成功</label><input id="drTarget" type="number" min="0" max="99" inputmode="numeric" placeholder="只计数"></div>
        <div class="dr-actions" role="group" aria-label="本轮第几次行动">
          <span>行动</span>
          <button type="button" data-action="1">1</button>
          <button type="button" data-action="2">2</button>
          <button type="button" data-action="3">3</button>
          <button type="button" data-action="4">4</button>
          <button type="button" data-action="5">5</button>
        </div>
      </div>
      <label class="dr-field" data-settings="damage" hidden>属性修正
        <select id="drModifier">
          <option value="2">双重弱点 +2</option>
          <option value="1">弱点 +1</option>
          <option value="0" selected>一般 ±0</option>
          <option value="-1">抗性 −1</option>
          <option value="-2">双重抗性 −2</option>
          <option value="immune">免疫</option>
        </select>
      </label>
      <label class="dr-field" data-settings="initiative" hidden>基础先攻
        <input type="number" id="drBase" min="0" max="99" inputmode="numeric" value="0">
      </label>
      <div class="dr-note"></div>
      <button id="drRoll" type="button">掷骰</button>
    </div>
    <div class="dr-tray">
      <div id="drOutput" role="status" aria-live="polite"></div>
      <div class="dr-will" hidden>
        <button type="button" id="drRetry">重掷失败骰</button>
        <button type="button" id="drBonus">追加 1 成功</button>
        <small>各耗 1 WP，同轮只能选一种。请自行记录意志值与轮次。</small>
      </div>
    </div>
  </div>
  <section class="dr-log" id="drLog" aria-label="掷骰记录" hidden>
    <div class="dr-log-head"><b>掷骰记录</b><small id="drLogMeta"></small><button type="button" id="drLogClear">清空</button></div>
    <ol id="drLogList"></ol>
  </section>
</div>

<details class="tool-help"><summary>如何设置骰池、难度与意志值？</summary>
<p>将基础能力或社交能力加上技能，得到骰池大小。选预设或输入 1～30 枚骰，按「掷骰」或回车。只想数成功时，留空所需成功数，或再点一次已选的行动。</p>
<p>普通判定后，可点选一枚失败骰，再用「孤注一掷」重掷它，默认选第一枚。也可用「扭转命运」追加一个不可移除的成功。两者同一轮不能并用。工具只处理本次掷骰，不修改角色卡。</p>
<p>伤痛、命中降低等额外修正请按规则另算。最近 100 次结果保存在本机浏览器。「再掷」沿用该次设置，重新掷整个骰池，不重复消耗意志值。</p>
</details>

## 结果怎么看

| 模式 | 结算规则 |
|:---|:---|
| <a href="#/02-system-explained?id=掷骰机制">普通判定</a> | 4、5、6 各计一个成功。成功数达到难度即通过，差 3 个或更多为大失败。 |
| <a href="#/04-pokemon-battles?id=伤害">伤害骰</a> | 输入算好攻防和加成的伤害骰池。零成功仍有 1 点基础伤害，但不加弱点伤害。抗性可减至 0。 |
| <a href="#/04-pokemon-battles?id=概率骰">概率骰</a> | 任一枚掷出 6 即触发，不计普通成功数。 |
| <a href="#/04-pokemon-battles?id=先攻">先攻骰</a> | 基础先攻（敏捷 + 警觉）加一枚 D6 的点数。平手先比基础先攻，再平手重掷。 |

## 常见判定

| 所需成功 | 任务难度 | 本轮行动 |
|:---:|:---|:---:|
| 1 | 棘手 | 第 1 次 |
| 2 | 挑战 | 第 2 次 |
| 3 | 困难 | 第 3 次 |
| 4 | 极难 | 第 4 次 |
| 5 | 近乎不可能（5+） | 第 5 次 |

<a href="#/04-pokemon-battles?id=冲抵-amp-闪避">冲抵与闪避</a>以对方命中成功数为难度。<a href="#/02-system-explained?id=意志值wp">意志值</a>的使用限制见第二章。
