import "dotenv/config";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonInteraction,
  ButtonStyle,
  Client,
  EmbedBuilder,
  GatewayIntentBits,
  GuildMember,
  Interaction,
} from "discord.js";
import { randomBytes } from "crypto";
import { prisma } from "./prisma";
import { CONFIG } from "./config";
import { hasRequiredSolToken } from "./checks/solana";
import { hasRequiredEthNft } from "./checks/ethereum";

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

function buildMainEmbed() {
  return new EmbedBuilder()
    .setTitle("Vérification des rôles")
    .setDescription(
      [
        "• Lier tes wallets Solana / Ethereum",
        "• Vérifier si tu as les rôles associés",
        "",
        "Utilise les boutons ci-dessous.",
      ].join("\n")
    );
}

function buildMainButtons() {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId("link_wallets")
      .setLabel("Lier / modifier mes wallets")
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("verify_roles")
      .setLabel("Vérifier maintenant")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("show_wallets")
      .setLabel("Voir / gérer mes wallets")
      .setStyle(ButtonStyle.Secondary)
  );
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user?.tag}`);

  const guild = await client.guilds.fetch(CONFIG.guildId);
  const channel = await guild.channels.fetch(CONFIG.verificationChannelId);

  if (!channel || !channel.isTextBased()) {
    console.error("Verification channel not found or not text-based");
    return;
  }

  await channel.send({
    embeds: [buildMainEmbed()],
    components: [buildMainButtons()],
  });

  console.log("Verification panel sent");
});

client.on("interactionCreate", async (interaction: Interaction) => {
  if (!interaction.isButton()) return;

  if (interaction.customId === "link_wallets") {
    await handleLinkWallets(interaction);
  } else if (interaction.customId === "verify_roles") {
    await handleVerifyRoles(interaction);
  } else if (interaction.customId === "show_wallets") {
    await handleShowWallets(interaction);
  } else if (interaction.customId === "unlink_sol") {
    await handleUnlinkSol(interaction);
  } else if (interaction.customId === "unlink_eth") {
    await handleUnlinkEth(interaction);
  }
});

async function handleLinkWallets(interaction: ButtonInteraction) {
  const discordId = interaction.user.id;

  try {
    // S'assurer qu'un User existe pour ce discordId
    await prisma.user.upsert({
      where: { discordId },
      create: { discordId },
      update: {},
    });

    const token = randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 1000 * 60 * 15);

    await prisma.linkToken.create({
      data: {
        token,
        discordId,
        expiresAt,
      },
    });

    const url = `${CONFIG.linkBaseUrl}?token=${token}`;

    await interaction.reply({
      ephemeral: true,
      content: `Utilise ce lien (valide 15 minutes) pour lier tes wallets :\n${url}`,
    });
  } catch (e) {
    console.error("handleLinkWallets error", e);
    const msg = "Un problème est survenu, réessaye dans quelques secondes.";

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ ephemeral: true, content: msg });
    } else {
      await interaction.reply({ ephemeral: true, content: msg });
    }
  }
}

async function handleVerifyRoles(interaction: ButtonInteraction) {
  const discordId = interaction.user.id;
  const guild = interaction.guild;
  if (!guild) {
    await interaction.reply({ ephemeral: true, content: "Guild introuvable." });
    return;
  }

  const member = await guild.members.fetch(discordId).catch(() => null);
  if (!member) {
    await interaction.reply({
      ephemeral: true,
      content: "Impossible de récupérer ton profil.",
    });
    return;
  }

  let user = await prisma.user.findUnique({ where: { discordId } });
  const now = new Date();

  if (user?.lastVerifyAt) {
    const diffSec = (now.getTime() - user.lastVerifyAt.getTime()) / 1000;
    if (diffSec < CONFIG.verifyCooldownSeconds) {
      const remaining = Math.floor(CONFIG.verifyCooldownSeconds - diffSec);
      await interaction.reply({
        ephemeral: true,
        content: `Tu dois attendre encore ${remaining} secondes avant une nouvelle vérif.`,
      });
      return;
    }
  }

  if (!user || (!user.solAddress && !user.ethAddress)) {
    await interaction.reply({
      ephemeral: true,
      content: `Aucun wallet lié pour ton compte.\nClique sur "Lier / modifier mes wallets" pour commencer.`,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  let hasSol = false;
  let hasEth = false;

  if (user.solAddress) {
    hasSol = await hasRequiredSolToken(user.solAddress).catch(() => false);
  }
  if (user.ethAddress) {
    hasEth = await hasRequiredEthNft(user.ethAddress).catch(() => false);
  }

  await syncRoles(member, hasSol, hasEth);

  user = await prisma.user.update({
    where: { discordId },
    data: { lastVerifyAt: now },
  });

  await interaction.editReply({
    content: [
      `Vérif terminée :`,
      `- Token Solana (100k+) : ${hasSol ? "✅" : "❌"}`,
      `- NFT Ethereum : ${hasEth ? "✅" : "❌"}`,
    ].join("\n"),
  });
}

async function syncRoles(
  member: GuildMember,
  hasSol: boolean,
  hasEth: boolean
) {
  const solRole = member.guild.roles.cache.get(CONFIG.roles.solHolderRoleId);
  const ethRole = member.guild.roles.cache.get(CONFIG.roles.ethNftHolderRoleId);

  if (solRole) {
    if (hasSol && !member.roles.cache.has(solRole.id)) {
      await member.roles.add(solRole);
    } else if (!hasSol && member.roles.cache.has(solRole.id)) {
      await member.roles.remove(solRole);
    }
  }

  if (ethRole) {
    if (hasEth && !member.roles.cache.has(ethRole.id)) {
      await member.roles.add(ethRole);
    } else if (!hasEth && member.roles.cache.has(ethRole.id)) {
      await member.roles.remove(ethRole);
    }
  }
}

function shorten(addr: string) {
  return addr.length > 12 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;
}

async function handleShowWallets(interaction: ButtonInteraction) {
  const discordId = interaction.user.id;

  const user = await prisma.user.findUnique({
    where: { discordId },
  });

  if (!user || (!user.solAddress && !user.ethAddress)) {
    await interaction.reply({
      ephemeral: true,
      content: "Tu n'as encore lié aucun wallet.",
    });
    return;
  }

  const lines: string[] = [];
  if (user.solAddress) {
    lines.push(`• **Solana** : \`${shorten(user.solAddress)}\``);
  }
  if (user.ethAddress) {
    lines.push(`• **Ethereum** : \`${shorten(user.ethAddress)}\``);
  }

  const row = new ActionRowBuilder<ButtonBuilder>();

  if (user.solAddress) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId("unlink_sol")
        .setLabel("Supprimer wallet Solana")
        .setStyle(ButtonStyle.Danger)
    );
  }

  if (user.ethAddress) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId("unlink_eth")
        .setLabel("Supprimer wallet Ethereum")
        .setStyle(ButtonStyle.Danger)
    );
  }

  await interaction.reply({
    ephemeral: true,
    content:
      "Wallets actuellement liés :\n" +
      lines.join("\n") +
      "\n\nTu peux les modifier avec le bouton **“Lier / modifier mes wallets”** ou les supprimer ci-dessous.",
    components: row.components.length ? [row] : [],
  });
}

async function handleUnlinkSol(interaction: ButtonInteraction) {
  const discordId = interaction.user.id;

  await prisma.user.update({
    where: { discordId },
    data: { solAddress: null },
  });

  await interaction.reply({
    ephemeral: true,
    content: "Wallet Solana supprimé de ton compte.",
  });
}

async function handleUnlinkEth(interaction: ButtonInteraction) {
  const discordId = interaction.user.id;

  await prisma.user.update({
    where: { discordId },
    data: { ethAddress: null },
  });

  await interaction.reply({
    ephemeral: true,
    content: "Wallet Ethereum supprimé de ton compte.",
  });
}

client.login(process.env.DISCORD_BOT_TOKEN);
