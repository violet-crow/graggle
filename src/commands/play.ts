import {AutocompleteInteraction, ChatInputCommandInteraction} from 'discord.js';
import {URL} from 'url';
import {SlashCommandBuilder, SlashCommandSubcommandsOnlyBuilder} from '@discordjs/builders';
import {inject, injectable, optional} from 'inversify';
import Spotify from 'spotify-web-api-node';
import Command from './index.js';
import {TYPES} from '../types.js';
import ThirdParty from '../services/third-party.js';
import getYouTubeAndSpotifySuggestionsFor, {SpotifySuggestionsUnavailableError} from '../utils/get-youtube-and-spotify-suggestions-for.js';
import KeyValueCacheProvider from '../services/key-value-cache.js';
import {ONE_HOUR_IN_SECONDS} from '../utils/constants.js';
import AddQueryToQueue from '../services/add-query-to-queue.js';
import {BASS_BOOST_EFFECTS, type PlaybackEffect} from '../services/player-types.js';

@injectable()
export default class implements Command {
  public readonly slashCommand: Partial<SlashCommandBuilder | SlashCommandSubcommandsOnlyBuilder> & Pick<SlashCommandBuilder, 'toJSON'>;

  public requiresVC = true;

  private readonly spotify?: Spotify;
  private readonly cache: KeyValueCacheProvider;
  private readonly addQueryToQueue: AddQueryToQueue;

  constructor(@inject(TYPES.ThirdParty) @optional() thirdParty: ThirdParty, @inject(TYPES.KeyValueCache) cache: KeyValueCacheProvider, @inject(TYPES.Services.AddQueryToQueue) addQueryToQueue: AddQueryToQueue) {
    this.spotify = thirdParty?.spotify;
    this.cache = cache;
    this.addQueryToQueue = addQueryToQueue;

    const queryDescription = thirdParty === undefined
      ? 'YouTube URL or search query'
      : 'YouTube URL, Spotify URL, or search query';

    this.slashCommand = new SlashCommandBuilder()
      .setName('play')
      .setDescription('play a song')
      .addStringOption(option => option
        .setName('query')
        .setDescription(queryDescription)
        .setAutocomplete(true)
        .setRequired(true))
      .addBooleanOption(option => option
        .setName('immediate')
        .setDescription('add track to the front of the queue'))
      .addBooleanOption(option => option
        .setName('shuffle')
        .setDescription('shuffle the input if you\'re adding multiple tracks'))
      .addBooleanOption(option => option
        .setName('split')
        .setDescription('if a track has chapters, split it'))
      .addBooleanOption(option => option
        .setName('skip')
        .setDescription('skip the currently playing track'))
      .addBooleanOption(option => option
        .setName('nightcore')
        .setDescription('play recorded YouTube tracks at 1.35× speed with higher pitch'))
      .addBooleanOption(option => option
        .setName('slowed')
        .setDescription('play recorded YouTube tracks at 0.80× speed with lower pitch and reverb'))
      .addBooleanOption(option => option
        .setName('bassboost')
        .setDescription('play recorded YouTube tracks with Bass Boost at level 1 by default'))
      .addIntegerOption(option => option
        .setName('bassboost-level')
        .setDescription('enable Bass Boost from 1 (original) to 5 (extreme distortion)')
        .setMinValue(1)
        .setMaxValue(BASS_BOOST_EFFECTS.length));
  }

  public async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const query = interaction.options.getString('query')!;
    const bassBoost = interaction.options.getBoolean('bassboost');
    const bassBoostLevel = interaction.options.getInteger('bassboost-level');
    const bassBoostEffect = BASS_BOOST_EFFECTS[(bassBoostLevel ?? 1) - 1];
    if (!bassBoostEffect) {
      throw new Error('Choose a Bass Boost level from 1 to 5.');
    }

    if (bassBoost === false && bassBoostLevel !== null) {
      throw new Error('Set bassboost to true or omit it when choosing a Bass Boost level.');
    }

    const effects: PlaybackEffect[] = (['nightcore', 'slowed'] as const)
      .filter(effect => interaction.options.getBoolean(effect));
    if (bassBoost || bassBoostLevel !== null) {
      effects.push(bassBoostEffect);
    }

    const [playbackEffect, additionalEffect] = effects;
    if (additionalEffect) {
      throw new Error('Choose one playback effect per request.');
    }

    await this.addQueryToQueue.addToQueue({
      interaction,
      query: query.trim(),
      addToFrontOfQueue: interaction.options.getBoolean('immediate') ?? false,
      shuffleAdditions: interaction.options.getBoolean('shuffle') ?? false,
      shouldSplitChapters: interaction.options.getBoolean('split') ?? false,
      skipCurrentTrack: interaction.options.getBoolean('skip') ?? false,
      playbackEffect,
    });
  }

  public async handleAutocompleteInteraction(interaction: AutocompleteInteraction): Promise<void> {
    const query = interaction.options.getString('query')?.trim();

    if (!query || query.length === 0) {
      await interaction.respond([]);
      return;
    }

    let queryProtocol: string | undefined;
    try {
      queryProtocol = new URL(query).protocol;
    } catch {}

    // Don't return suggestions for supported provider URLs
    if (queryProtocol && ['http:', 'https:', 'spotify:'].includes(queryProtocol)) {
      await interaction.respond([]);
      return;
    }

    let suggestions;

    try {
      suggestions = await this.cache.wrap(
        getYouTubeAndSpotifySuggestionsFor,
        query,
        this.spotify,
        10,
        {
          expiresIn: ONE_HOUR_IN_SECONDS,
          key: `autocomplete:${query}`,
        });
    } catch (error: unknown) {
      if (error instanceof SpotifySuggestionsUnavailableError) {
        suggestions = error.suggestions;
      } else {
        throw error;
      }
    }

    await interaction.respond(suggestions);
  }
}
