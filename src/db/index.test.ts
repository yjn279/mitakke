import { deleteItem } from './index';
import { deleteThumbnail } from '../meta/thumbnails';

jest.mock('expo-sqlite', () => ({}));
jest.mock('../meta/thumbnails', () => ({ deleteThumbnail: jest.fn() }));

describe('deleteItem', () => {
  it('deletes the row and its thumbnail file by the time it resolves', async () => {
    const db = { getAllAsync: jest.fn().mockResolvedValue([{ thumbnail: 'a.jpg' }]) };
    await deleteItem(db as never, 'a');
    expect(db.getAllAsync).toHaveBeenCalledWith(expect.stringContaining('DELETE'), ['a']);
    expect(deleteThumbnail).toHaveBeenCalledWith('a.jpg');
  });

  it('leaves files alone when the item has no thumbnail', async () => {
    (deleteThumbnail as jest.Mock).mockClear();
    const db = { getAllAsync: jest.fn().mockResolvedValue([{ thumbnail: '' }]) };
    await deleteItem(db as never, 'a');
    expect(deleteThumbnail).not.toHaveBeenCalled();
  });
});
