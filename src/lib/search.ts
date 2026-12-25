/** Semua kata harus ada di nama, urutannya bebas: "teh es" menemukan "Es Teh". */
export const matchesSearch = (name: string, search: string) => {
    const lowerName = name.toLowerCase();
    return search.toLowerCase().split(/\s+/).every((word) => lowerName.includes(word));
};
