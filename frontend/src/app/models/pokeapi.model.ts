// Raw shapes returned by https://pokeapi.co/api/v2

export type NamedApiResource = {
  name: string;
  url: string;
};

export type NamedApiResourceList = {
  count: number;
  next: string | null;
  previous: string | null;
  results: NamedApiResource[];
};
