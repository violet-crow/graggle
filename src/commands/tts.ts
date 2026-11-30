import {ChatInputCommandInteraction} from 'discord.js';
import {SlashCommandBuilder} from '@discordjs/builders';
import {inject, injectable} from 'inversify';
import {TYPES} from '../types.js';
import PlayerManager from '../managers/player.js';
import {responseText} from '../utils/responses.js';
import Command from './index.js';

@injectable()
export default class implements Command {
  public readonly slashCommand = new SlashCommandBuilder()
    .setName('tts')
    .setDescription('toggle spoken announcements at the start of each track');

  public requiresVC = true;

  constructor(@inject(TYPES.Managers.Player) private readonly playerManager: PlayerManager) {}

  public async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const player = this.playerManager.get(interaction.guild!.id);
    player.ttsEnabled = !player.ttsEnabled;
    await interaction.reply(responseText(player.ttsEnabled ? 'tts.enabled' : 'tts.disabled'));
  }
}
