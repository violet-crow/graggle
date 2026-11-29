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
    .setName('autoplay')
    .setDescription('toggle similar songs when the queue runs out');

  public requiresVC = true;

  constructor(@inject(TYPES.Managers.Player) private readonly playerManager: PlayerManager) {}

  public async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const player = this.playerManager.get(interaction.guild!.id);
    const enable = !player.autoplayEnabled;
    if (enable && (!player.voiceConnection || !player.getCurrent())) {
      throw new Error('queue a song before turning on autoplay');
    }

    player.setAutoplayEnabled(enable);
    await interaction.reply(responseText(enable ? 'autoplay.enabled' : 'autoplay.disabled'));
  }
}
