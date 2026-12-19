// Gatitos guardados (cataas.com): solo el id del gatito y la frase. No se baja ninguna imagen:
// el perfil la muestra con https://cataas.com/cat/<id>[/says/<frase>]. Sin descargas no hay SSRF
// ni costo de almacenamiento en S3.
import { DeleteCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ulid } from "ulid";
import { makeDocClient, TABLE_NAME } from "./client";
import { userPk } from "./table";

const doc = makeDocClient();
const PREFIX = "CATFAV#";

export interface CatFavorite {
  id: string;
  catId: string;
  phrase: string;
  savedAt: string;
}

export async function saveCatFavorite(sub: string, catId: string, phrase: string): Promise<CatFavorite> {
  const fav: CatFavorite = { id: ulid(), catId, phrase, savedAt: new Date().toISOString() };
  await doc.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { PK: userPk(sub), SK: `${PREFIX}${fav.id}`, type: "catfav", ...fav },
  }));
  return fav;
}

export async function listCatFavorites(sub: string): Promise<CatFavorite[]> {
  const res = await doc.send(new QueryCommand({
    TableName: TABLE_NAME,
    KeyConditionExpression: "PK = :pk AND begins_with(SK, :p)",
    ExpressionAttributeValues: { ":pk": userPk(sub), ":p": PREFIX },
    ScanIndexForward: false,
  }));
  return (res.Items ?? []).map((i) => ({
    id: i.id as string,
    catId: i.catId as string,
    phrase: (i.phrase as string) ?? "",
    savedAt: i.savedAt as string,
  }));
}

export async function deleteCatFavorite(sub: string, id: string): Promise<void> {
  await doc.send(new DeleteCommand({ TableName: TABLE_NAME, Key: { PK: userPk(sub), SK: `${PREFIX}${id}` } }));
}
