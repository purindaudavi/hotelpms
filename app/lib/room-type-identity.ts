// Persisted snapshots may retain an old display name after a catalog rename.
// Compare stable IDs whenever both records have them; names support legacy data.
export function sameRoomType(id: string | undefined, name: string, otherId: string | undefined, otherName: string) {
  return id && otherId ? id === otherId : name === otherName;
}
