require('dotenv').config();
const fs = require("fs");

let database = require("./database.json");

function saveDatabase() {
  fs.writeFileSync(
    "./database.json",
    JSON.stringify(database, null, 2)
  );
}

const {
  Client,
  GatewayIntentBits,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes,
  SlashCommandBuilder
} = require('discord.js');
const {
  joinVoiceChannel,
  entersState,
  VoiceConnectionStatus,
  EndBehaviorType,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  StreamType
} = require('@discordjs/voice');
const OpenAI = require("openai");
const prism = require("prism-media");
const { Readable } = require("stream");

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences
  ]
});

const GUILD_ID = "1584311164928532604";
const CHANNEL_ID = "1585149100947406918";
const STATS_CATEGORY_ID = "1526330699517526158";

let voiceConnection = null;
// RAVEN VOICE AI
let voiceAIActive = false;
let voiceAIProcessing = new Set();
let voiceAIContext = new Map();
// RAVEN VOICE AI STATE
let voiceAIAllowedUsers = new Set();
let voiceAIPlayer = createAudioPlayer();
// RAVEN VOICE AI COMMANDS
const voiceAICommands = [
  new SlashCommandBuilder()
    .setName("voiceai")
    .setDescription("RAVEN Voice AI controls")
    .addSubcommand(sub =>
      sub.setName("start")
        .setDescription("Start Raven Voice AI")
    )
    .addSubcommand(sub =>
      sub.setName("stop")
        .setDescription("Stop Raven Voice AI")
    )
    .addSubcommand(sub =>
      sub.setName("clear")
        .setDescription("Clear Raven AI conversation")
    )
].map(command => command.toJSON());

async function registerVoiceAICommands() {
  try {
    const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

    const route = Routes.applicationGuildCommands(
  "1524690555966062612",
  GUILD_ID
);

const existing = await rest.get(route);
const current = existing.find(cmd => cmd.name === "voiceai");

if (current) {
  await rest.patch(
    Routes.applicationGuildCommand(
      "1524690555966062612",
      GUILD_ID,
      current.id
    ),
    { body: voiceAICommands[0] }
  );
} else {
  await rest.post(route, { body: voiceAICommands[0] });
}

    console.log("RAVEN VOICE AI COMMANDS REGISTERED");
  } catch (error) {
    console.error("VOICE AI COMMAND ERROR:", error);
  }
}
client.once("ready", async () => {
    console.log(`Logged in as ${client.user.tag}`);
    console.log("BOT ID:", client.user.id);
    await registerVoiceAICommands();

    try {
        const guild = await client.guilds.fetch(GUILD_ID);

        if (!guild) {
            console.log("GUILD NOT FOUND!");
            return;
        }

        const channel = await guild.channels.fetch(CHANNEL_ID);

        if (!channel || !channel.isVoiceBased()) {
            console.log("VOICE CHANNEL NOT FOUND!");
            return;
        }

        const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: false,
    debug: true
});
connection.receiver.speaking.on("start", userId => {
  if (!voiceAIActive) return;
  if (!voiceAIAllowedUsers.has(userId)) return;
  if (voiceAIProcessing.has(userId)) return;

  console.log("RAVEN: Authorized user started speaking:", userId);

  voiceAIProcessing.add(userId);

  const audioStream = connection.receiver.subscribe(userId, {
    end: {
      behavior: EndBehaviorType.AfterSilence,
      duration: 1000
    }
  });

  const chunks = [];

  audioStream.on("data", chunk => {
    chunks.push(chunk);
  });

  audioStream.on("end", () => {
    voiceAIProcessing.delete(userId);
    console.log("RAVEN: Audio received:", chunks.length, "chunks");
  });

  audioStream.on("error", error => {
    voiceAIProcessing.delete(userId);
    console.error("RAVEN AUDIO ERROR:", error);
  });
});

voiceConnection = connection;

connection.on("debug", message => {
    console.log("[VOICE DEBUG]", message);
});

connection.on("stateChange", (oldState, newState) => {
    console.log("[VOICE STATE]", oldState.status, "->", newState.status);

    if (newState.networking) {
        console.log(
            "[VOICE NETWORK]",
            JSON.stringify(newState.networking.state)
        );
    }
});
        connection.on("error", error => {
            console.error("VOICE CONNECTION ERROR:", error);
        });

        await entersState(
            connection,
            VoiceConnectionStatus.Ready,
            30000
        );

        console.log("SUCCESS: Connected to RAVEN voice!");

    } catch (error) {
        console.error("VOICE ERROR:", error);
    }
});
const badWords = [
  "nami",
  "97boun",
  "zbo",
  "nega3rek",
  "na7wik",
  "nikk",
  "zokk",
  "rbk",
  "tiz",
  "NA3tizmok",
  "sowa",
  "7atchoun",
  "bazol",
  "ziza",
  "97ba",
  "zbi",
  "zb",
  "nik mok"
];
const LOG_CHANNEL_ID = "1525385648964632637";

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  const content = message.content.toLowerCase();

if (badWords.some(word => {
  const regex = new RegExp(`\\b${word}\\b`, "i");
  return regex.test(content);
})) {

    await message.delete();

    await message.member.timeout(
      10 * 60 * 1000,
      "Bad words"
    );

    const logChannel = message.guild.channels.cache.get(LOG_CHANNEL_ID);

    if (logChannel) {
      logChannel.send(
        `🛡️ **Moderation Log**\n\n` +
        `👤 User: ${message.author}\n` +
        `⚠️ Reason: Bad words\n` +
        `⏱️ Timeout: 10 minutes\n` +
        `💬 Message: ${message.content}`
      );
    }

    return;
  }

});



client.once("ready", async () => {
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) return;

  const category = guild.channels.cache.get(STATS_CATEGORY_ID);
  if (!category) return;

  const updateStats = async () => {
    try {
      const members = guild.memberCount;
const bots = guild.members.cache.filter(m => m.user.bot).size;
const online = guild.members.cache.filter(
  m => m.presence && m.presence.status !== "offline"
).size;


      const stats = [
        { key: "Members:", name: `👥 Members: ${members}` },
        { key: "Online:", name: `🟢 Online: ${online}` },
        { key: "Bots:", name: `🤖 Bots: ${bots}` }
      ];

      for (const stat of stats) {
        let channel = guild.channels.cache.find(
          c => c.parentId === category.id &&
          c.type === ChannelType.GuildVoice &&
          c.name.includes(stat.key)
        );

        if (!channel) {
          channel = await guild.channels.create({
            name: stat.name,
            type: ChannelType.GuildVoice,
            parent: category.id,
            permissionOverwrites: [
              { id: guild.id, deny: ["Connect"] }
            ]
          });
        } else if (channel.name !== stat.name) {
          await channel.setName(stat.name);
        }
      }

      console.log(`STATS UPDATED: ${members} | ${online} | ${bots}`);
    } catch (error) {
      console.error("Stats error:", error);
    }
  };

  await updateStats();
  setInterval(updateStats, 60000);
});

const VOICE_CHANNELS_NOTIFY = [
  "1525137672996261948",
  "1525137971353751656",
  "1525138351680782366",
  "1525165226989981759",
  "1525165698848915699",
  "1525165957264310303"
];

const ROLE_CHANNEL_ID = "1525602055664959689";


client.on("voiceStateUpdate", async (oldState, newState) => {

  // العضو دخل فويس جديد
  if (!oldState.channelId && newState.channelId) {

    if (!VOICE_CHANNELS_NOTIFY.includes(newState.channelId)) return;

    const member = newState.member;

    if (member.user.bot) return;

    // منع التكرار
    if (!database.sentUsers) database.sentUsers = [];
    
    if (database.sentUsers.includes(member.id)) return;

database.sentUsers.push(member.id);
saveDatabase();

    try {
      await member.send(
`🔔 **Notification Role**

مرحباً ${member.user.username} 👋

إذا تريد تستلم إشعارات السيرفر، خذ الرول من هنا:

<#1525602055664959689>

شكراً لانضمامك ❤️`
      );

      console.log(`DM sent to ${member.user.tag}`);

    } catch (error) {
      console.log(`Cannot send DM to ${member.user.tag}`);
    }
  }
});
client.on("messageCreate", async (message) => {
  console.log("MESSAGE:", message.content);
  if (message.author.bot) return;

  if (message.content === "!ping") {
    const msg = await message.reply("🏓 Pinging...");

    const latency = msg.createdTimestamp - message.createdTimestamp;

    await msg.edit(
      `🏓 **Pong!**
⚡ Bot: ${latency}ms
🌐 API: ${client.ws.ping}ms`
    );
  }
});
const GAME_CHANNELS = {
  "1525137559624351855": "1525163693933858876",
  "1525137903473397871": "1525157422069583953",
  "1525138258760040478": "1525163596726796408",
  "1525165141824376913": "1525166182074683423",
  "1525165616485371944": "1525166048758861975",
  "1525165857582354574": "1525166113602666670"
};

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  const allowedRole = GAME_CHANNELS[message.channel.id];

  if (!allowedRole) return;

  for (const role of message.mentions.roles.values()) {

    if (role.id !== allowedRole) {

      console.log(
  `❌ Wrong mention: ${role.id} in channel ${message.channel.id}`
);

      await message.delete().catch(() => {});

      const warn = await message.channel.send(
        `❌ ${message.author} هذا الشات مخصص لهذه اللعبة فقط.`
      );

      setTimeout(() => {
        warn.delete().catch(() => {});
      }, 5000);

      break;
    }
  }
});
console.log("GAME MENTION SYSTEM LOADED");
client.on("voiceStateUpdate", (oldState, newState) => {
  console.log("VOICE EVENT");
console.log("OLD:", oldState.channelId);
console.log("NEW:", newState.channelId);

  // دخل فويس
  if (!oldState.channelId && newState.channelId) {

    if (!database.voiceTime) database.voiceTime = {};

    database.voiceTime[newState.member.id] = {
      joinTime: Date.now()
    };
    console.log("Saved join time for:", newState.member.user.tag);

    saveDatabase();
  }


  // خرج من الفويس
  if (oldState.channelId && !newState.channelId) {

    const userId = oldState.member.id;

    if (!database.voiceTime) database.voiceTime = {};

    if (database.voiceTime[userId]) {

      const time =
        Date.now() - database.voiceTime[userId].joinTime;

      const minutes = Math.floor(time / 60000);
      console.log("Minutes calculated:", minutes);

      if (!database.users) database.users = {};
      if (!database.users[userId]) {
        database.users[userId] = {};
      }

      if (!database.users[userId].voiceMinutes) {
        database.users[userId].voiceMinutes = 0;
      }

      database.users[userId].voiceMinutes += minutes;
      console.log("Total voice minutes:", database.users[userId].voiceMinutes);

      delete database.voiceTime[userId];

      saveDatabase();
    }
  }

});

client.on("messageCreate", async (message) => {

  if (message.author.bot) return;

  if (message.content === "!rank") {  

  if (!database.users) database.users = {};

  if (!database.users[message.author.id]) {
    database.users[message.author.id] = {
      voiceMinutes: 0
    };
  }

  const minutes = database.users[message.author.id].voiceMinutes || 0;

  let rank;
  let next;

  if (minutes < 100) {
    rank = "🥉 Bronze";
    next = 100;
  } 
  else if (minutes < 300) {
    rank = "🥈 Silver";
    next = 300;
  }
  else if (minutes < 600) {
    rank = "🥇 Gold";
    next = 600;
  }
  else if (minutes < 1000) {
    rank = "💎 Diamond";
    next = 1000;
  }
  else {
    rank = "👑 Immortal";
    next = "MAX";
  }

  message.reply(
`🏆 **Rank**

👤 User: ${message.author}

🎧 Voice Time: **${minutes} minutes**

⭐ Rank: **${rank}**

📈 Next Rank: **${next === "MAX" ? "MAX" : next + " minutes"}**`
  );
}
});
// ===============================
// RAVEN FIVEM TICKET SYSTEM
// ===============================

const FIVEM_PANEL_CHANNEL_ID = "1585410253296635925";
const FIVEM_CATEGORY_ID = "1585412227723174070";

const OWNER_ROLE_ID = "1584311165117538457";
const DEVELOPER_ROLE_ID = "1584311165117538455";

client.once("ready", async () => {
  try {
    const panel = await client.channels.fetch(
      FIVEM_PANEL_CHANNEL_ID
    );

    if (!panel || !panel.isTextBased()) return;

    const messages = await panel.messages.fetch({ limit: 50 });

    const exists = messages.some(msg =>
      msg.author.id === client.user.id &&
      msg.components.some(row =>
        row.components.some(button =>
          button.customId === "raven_ticket_open"
        )
      )
    );

    if (exists) return;

    const embed = new EmbedBuilder()
      .setColor("#1877F2")
      .setTitle("🐦 RAVEN | FIVEM SUPPORT")
      .setDescription(
        "Welcome to RAVEN Support!\n\n" +
        "اضغط على الزر لفتح تذكرة خاصة بك.\n\n" +
        "🎫 Private Ticket\n" +
        "📷 Screenshot Support\n" +
        "🛠️ Staff Assistance"
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("raven_ticket_open")
        .setLabel("OPEN TICKET")
        .setEmoji("🎫")
        .setStyle(ButtonStyle.Primary)
    );

    await panel.send({
      embeds: [embed],
      components: [row]
    });

    console.log("RAVEN TICKET PANEL CREATED");

  } catch (error) {
    console.error("TICKET PANEL ERROR:", error);
  }
});
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "voiceai") return;

  const action = interaction.options.getSubcommand();

  if (!openai) {
    return interaction.reply({
      content: "❌ OpenAI API Key غير موجود في Railway Variables.",
      ephemeral: true
    });
  }

  if (action === "start") {
    if (!interaction.member.voice?.channel) {
      return interaction.reply({
        content: "❌ ادخل إلى روم صوتي أولاً.",
        ephemeral: true
      });
    }

    voiceAIAllowedUsers.add(interaction.user.id);
voiceAIActive = true;

    await interaction.reply({
      content: "🐦 Raven Voice AI is now active. سيتم إعلام الموجودين بأن معالجة الصوت مفعّلة.",
      ephemeral: true
    });

    await interaction.member.voice.channel.send(
      "🎙️ Raven Voice AI مفعّل. سيتم معالجة صوت العضو الذي فعّل الخدمة فقط، ولن يتم حفظ التسجيلات."
    );
  }

  if (action === "stop") {
    voiceAIAllowedUsers.delete(interaction.user.id);
voiceAIActive = voiceAIAllowedUsers.size > 0;

    await interaction.reply({
      content: "🛑 تم إيقاف Raven Voice AI. البوت سيبقى في الروم الصوتي.",
      ephemeral: true
    });
  }

  if (action === "clear") {
    voiceAIContext.delete(interaction.user.id);

    await interaction.reply({
      content: "🧹 تم مسح سياق محادثتك مع Raven.",
      ephemeral: true
    });
  }
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isButton()) return;

  if (interaction.customId === "raven_ticket_open") {
    await interaction.deferReply({ ephemeral: true });

    try {
      const guild = interaction.guild;
      const category = await guild.channels.fetch(
        FIVEM_CATEGORY_ID
      );

      if (!category || category.type !== ChannelType.GuildCategory) {
        return interaction.editReply("Category not found!");
      }

      const channels = await guild.channels.fetch();

      const existing = channels.find(channel =>
  channel?.parentId === category.id &&
  channel?.topic === `RAVEN_OWNER:${interaction.user.id}`
);

      if (existing) {
        return interaction.editReply(
          `عندك تكت مفتوح: ${existing}`
        );
      }

      const username = interaction.user.username
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 16) || "member";

      const ticket = await guild.channels.create({
        name: `fivem-${username}`,
        type: ChannelType.GuildText,
        parent: category.id,
        topic: `RAVEN_OWNER:${interaction.user.id}`,
        permissionOverwrites: [
          {
            id: guild.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles
            ]
          },
          ...[OWNER_ROLE_ID, DEVELOPER_ROLE_ID].map(id => ({
            id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          }))
        ]
      });

      const embed = new EmbedBuilder()
        .setColor("#1877F2")
        .setTitle("🐦 RAVEN SUPPORT")
        .setDescription(
          `Welcome ${interaction.user}!\n\n` +
          "اكتب طلبك هنا وأرفق الصور اللازمة.\n" +
          "فريق RAVEN سيساعدك."
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("raven_ticket_close")
          .setLabel("CLOSE TICKET")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger)
      );

      await ticket.send({
        content: `${interaction.user}`,
        embeds: [embed],
        components: [row]
      });

      await interaction.editReply(
        `✅ تم فتح التكت: ${ticket}`
      );

    } catch (error) {
      console.error(error);
      await interaction.editReply("حدث خطأ في فتح التكت.");
    }
  }

  if (interaction.customId === "raven_ticket_close") {
    const channel = interaction.channel;
    const ownerId = channel.topic?.replace("RAVEN_OWNER:", "");

    const member = await interaction.guild.members.fetch(
      interaction.user.id
    );

    const isStaff =
      member.roles.cache.has(OWNER_ROLE_ID) ||
      member.roles.cache.has(DEVELOPER_ROLE_ID);

    if (interaction.user.id !== ownerId && !isStaff) {
      return interaction.reply({
        content: "❌ ما عندك صلاحية.",
        ephemeral: true
      });
    }

    await channel.permissionOverwrites.edit(ownerId, {
      SendMessages: false,
      AttachFiles: false
    });

    await channel.send("🔒 تم إغلاق التكت.");

    await interaction.reply({
      content: "✅ تم إغلاق التكت.",
      ephemeral: true
    });
  }
});
// =====================================
// RAVEN IMAGE REVIEW SYSTEM
// =====================================

client.on("messageCreate", async message => {
  if (message.author.bot) return;
  if (!message.guild) return;

  // التحقق أن الرسالة داخل تكت RAVEN
  const topic = message.channel.topic;

  if (!topic || !topic.startsWith("RAVEN_OWNER:")) return;

  // استخراج الصور المرسلة
  const images = [...message.attachments.values()].filter(file => {
    const type = (file.contentType || "").toLowerCase();
    const name = (file.name || "").toLowerCase();

    return type.startsWith("image/") ||
      /\.(png|jpg|jpeg|gif|webp|bmp)$/i.test(name);
  });

  if (images.length === 0) return;

  try {
    const embeds = images.slice(0, 10).map(image =>
      new EmbedBuilder()
        .setColor("#1877F2")
        .setTitle("🐦 RAVEN | IMAGE REVIEW")
        .setDescription(
          `👤 Submitted by: ${message.author}\n` +
          `📷 Image received successfully.`
        )
        .setImage(image.url)
        .setFooter({ text: `Submission: ${message.id}` })
    );

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`raven_review_approve:${message.id}`)
        .setLabel("APPROVE")
        .setEmoji("✅")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId(`raven_review_reject:${message.id}`)
        .setLabel("REJECT")
        .setEmoji("❌")
        .setStyle(ButtonStyle.Danger)
    );

    await message.reply({
      content: "📋 **RAVEN STAFF — IMAGE REVIEW**",
      embeds,
      components: [buttons]
    });

    console.log("RAVEN IMAGE REVIEW CREATED");

  } catch (error) {
    console.error("IMAGE REVIEW ERROR:", error);
  }
});

// =====================================
// APPROVE / REJECT BUTTONS
// =====================================

client.on("interactionCreate", async interaction => {
  if (!interaction.isButton()) return;

  const [action, submissionId] = interaction.customId.split(":");

  if (
    action !== "raven_review_approve" &&
    action !== "raven_review_reject"
  ) return;

  try {
    const member = await interaction.guild.members.fetch(
      interaction.user.id
    );

    const isStaff =
      member.roles.cache.has(OWNER_ROLE_ID) ||
      member.roles.cache.has(DEVELOPER_ROLE_ID);

    if (!isStaff) {
      return interaction.reply({
        content: "❌ هذه الأزرار خاصة بالإدارة فقط.",
        ephemeral: true
      });
    }

    const source = await interaction.channel.messages
      .fetch(submissionId)
      .catch(() => null);

    if (!source || source.author.bot || source.attachments.size === 0) {
      return interaction.reply({
        content: "❌ لم يتم العثور على الصورة الأصلية.",
        ephemeral: true
      });
    }

    const approved = action === "raven_review_approve";

    const embeds = interaction.message.embeds.map(embed =>
      EmbedBuilder.from(embed)
        .setTitle(
          approved
            ? "✅ APPROVED — RAVEN"
            : "❌ REJECTED — RAVEN"
        )
        .setColor(approved ? "#16A34A" : "#DC2626")
        .setFooter({
          text: `Reviewed by ${interaction.user.tag}`
        })
    );

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`raven_review_approve:${submissionId}`)
        .setLabel(approved ? "APPROVED" : "APPROVE")
        .setStyle(ButtonStyle.Success)
        .setDisabled(true),

      new ButtonBuilder()
        .setCustomId(`raven_review_reject:${submissionId}`)
        .setLabel(approved ? "REJECT" : "REJECTED")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(true)
    );

    await interaction.update({
      embeds,
      components: [buttons]
    });

    await interaction.channel.send(
      approved
        ? `✅ ${source.author} — تم قبول الصورة بواسطة ${interaction.user}.`
        : `❌ ${source.author} — تم رفض الصورة بواسطة ${interaction.user}.`
    );

    console.log(
      `RAVEN REVIEW: ${approved ? "APPROVED" : "REJECTED"}`
    );

  } catch (error) {
    console.error("REVIEW BUTTON ERROR:", error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: "حدث خطأ أثناء مراجعة الصورة.",
        ephemeral: true
      }).catch(() => {});
    }
  }
});
client.login(process.env.TOKEN);