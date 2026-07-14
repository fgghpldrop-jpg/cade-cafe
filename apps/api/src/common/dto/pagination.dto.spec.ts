import { paginate, paginationArgs } from './pagination.dto';

describe('paginationArgs', () => {
  it('calculates skip/take for page 1', () => {
    expect(paginationArgs(1, 20)).toEqual({ skip: 0, take: 20, page: 1, limit: 20 });
  });

  it('calculates skip/take for page 3', () => {
    expect(paginationArgs(3, 10)).toEqual({ skip: 20, take: 10, page: 3, limit: 10 });
  });

  it('caps limit at 100', () => {
    expect(paginationArgs(1, 500).limit).toBe(100);
  });

  it('enforces minimum page of 1', () => {
    expect(paginationArgs(0, 20).page).toBe(1);
  });
});

describe('paginate', () => {
  it('returns paginated result with meta', () => {
    const result = paginate([1, 2, 3], 25, 2, 10);
    expect(result.data).toEqual([1, 2, 3]);
    expect(result.meta).toEqual({
      total: 25,
      page: 2,
      limit: 10,
      totalPages: 3,
    });
  });
});
