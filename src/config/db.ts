import { Collection, MongoClient } from "mongodb";
import type { AlumnoT, AsignaturaT } from "../models/types";


const client = new MongoClient("mongodb+srv://practica4:ho8NhwhMkMZrNSoq@cluster0.hbcxyqw.mongodb.net/");


let alumnosCollection: Collection<AlumnoT>;
let asignaturasCollection: Collection<AsignaturaT>;

export const connectDB = async () => {
    await client.connect();

    const db = client.db("Practica4");

    alumnosCollection = db.collection<AlumnoT>("alumnos");

    asignaturasCollection = db.collection<AsignaturaT>("asignaturas");

    console.log("Conectado a MongoDB")
};

export const getAlumnosCollection = () => {
    return alumnosCollection
}

export const getAsignaturasCollection = () => {
    return asignaturasCollection
}
