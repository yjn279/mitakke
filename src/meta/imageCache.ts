import { Image } from 'expo-image';

/**
 * The most memory the decoded photos may hold (bytes). A screen of cards holds about 3 screens' worth at roughly 1 MB
 * each, so this keeps them with room to spare while the memory stays far below what the whole app may use.
 */
export const IMAGE_MEMORY_LIMIT = 64 * 1024 * 1024;

/** Sets the limit on the decoded photos kept in memory. Called once at start. */
export function limitImageMemory(): void {
  Image.configureCache({ maxMemoryCost: IMAGE_MEMORY_LIMIT });
}
