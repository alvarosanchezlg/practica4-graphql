import { getAlumnosCollection, getAsignaturasCollection } from "../config/db";
import { ObjectId } from "mongodb";
import type { AlumnoPatchT, AlumnoT, AsignaturaPatchT, AsignaturaT } from "../models/types";

const checkAsignaturasExisten = async (asignaturas: ObjectId[]) => {
    const collection = getAsignaturasCollection();
    const asignaturasQueExisten = await collection.find({ _id: { $in: asignaturas } }).toArray();
    if (asignaturasQueExisten.length !== asignaturas.length) {
        throw new Error("Algunas asignaturas no existen")
    }
}

const checkAlumnosExisten = async (alumnos: ObjectId[]) => {
    const collection = getAlumnosCollection();
    const alumnosQueExisten = await collection.find({ _id: { $in: alumnos } }).toArray();
    if (alumnosQueExisten.length !== alumnos.length) {
        throw new Error("Algunos alumnos no existen")
    }
}

export const resolvers = {
    Query: {
        alumnos: async () => {
            const collection = getAlumnosCollection();
            return await collection.find().toArray();
        },
        alumno: (_: unknown, args: { id: string }) => {
            const collection = getAlumnosCollection();
            return collection.findOne({ _id: new ObjectId(args.id) });
        },
        alumnosPorEdad: (_: unknown, args: { edad: number }) => {
            const collection = getAlumnosCollection();
            return collection.find({ edad: args.edad }).toArray();
        },
        asignaturas: async () => {
            const collection = getAsignaturasCollection();
            return await collection.find().toArray();
        },
        asignatura: (_: unknown, args: { id: string }) => {
            const collection = getAsignaturasCollection();
            return collection.findOne({ _id: new ObjectId(args.id) });
        },
        asignaturasPorCurso: (_: unknown, args: { curso: number }) => {
            const collection = getAsignaturasCollection();
            return collection.find({ curso: args.curso }).toArray();
        },
        alumnosPorAsignatura: (_: unknown, args: { asignaturaId: string }) => {
            const collection = getAlumnosCollection();
            return collection.find({ asignaturas: new ObjectId(args.asignaturaId) }).toArray();
        },
        asignaturasPorAlumno: async (_: unknown, args: { alumnoId: string }) => {
            const alumno = await getAlumnosCollection().findOne({ _id: new ObjectId(args.alumnoId) });
            if (!alumno) {
                throw new Error("El alumno no existe")
            }
            const collection = getAsignaturasCollection();
            return await collection.find({ _id: { $in: alumno.asignaturas as ObjectId[] } }).toArray();
        }
    },
    Mutation: {
        crearAlumno: async (_: unknown, args: { input: AlumnoT }) => {
            const collection = getAlumnosCollection();

            const nuevoAlumno: AlumnoT = {
                ...args.input,
                asignaturas: (args.input.asignaturas || []).map(idAsignatura => new ObjectId(idAsignatura as string))
            }

            await checkAsignaturasExisten(nuevoAlumno.asignaturas as ObjectId[]);

            const insertado = await collection.insertOne(nuevoAlumno);

            return await collection.findOne({ _id: insertado.insertedId });
        },
        actualizarAlumno: async (_: unknown, args: { id: string, input: AlumnoPatchT }) => {
            const collection = getAlumnosCollection();
            const id = new ObjectId(args.id);
            if (args.input.asignaturas) {
                await checkAsignaturasExisten(args.input.asignaturas.map(idAsignatura => new ObjectId(idAsignatura as string)))
            }
            return await collection.findOneAndUpdate(
                { _id: id },
                { $set: args.input.asignaturas ? {
                    ...args.input,
                    asignaturas: args.input.asignaturas.map(idAsignatura => new ObjectId(idAsignatura as string))
                } : args.input },
                { returnDocument: "after" }
            );
        },
        eliminarAlumno: (_: unknown, args: { id: string }) => {
            const collection = getAlumnosCollection();
            return collection.findOneAndDelete({ _id: new ObjectId(args.id) });
        },
        crearAsignatura: async (_: unknown, args: { input: AsignaturaT }) => {
            const collection = getAsignaturasCollection();

            // los alumnos no se guardan en la asignatura, se guarda la asignatura en cada alumno
            const { alumnos, ...datos } = args.input;
            const idsAlumnos = (alumnos || []).map(idAlumno => new ObjectId(idAlumno as string));

            await checkAlumnosExisten(idsAlumnos);

            const insertada = await collection.insertOne(datos);

            await getAlumnosCollection().updateMany(
                { _id: { $in: idsAlumnos } },
                { $addToSet: { asignaturas: insertada.insertedId } }
            );

            return await collection.findOne({ _id: insertada.insertedId });
        },
        actualizarAsignatura: async (_: unknown, args: { id: string, input: AsignaturaPatchT }) => {
            const collection = getAsignaturasCollection();
            const id = new ObjectId(args.id);
            const { alumnos, ...cambios } = args.input;

            if (alumnos) {
                const idsAlumnos = alumnos.map(idAlumno => new ObjectId(idAlumno as string));
                await checkAlumnosExisten(idsAlumnos);

                // se quita la asignatura a todos y se pone solo a los alumnos nuevos
                await getAlumnosCollection().updateMany({ asignaturas: id }, { $pull: { asignaturas: id } });
                await getAlumnosCollection().updateMany(
                    { _id: { $in: idsAlumnos } },
                    { $addToSet: { asignaturas: id } }
                );
            }

            if (Object.keys(cambios).length > 0) {
                await collection.updateOne({ _id: id }, { $set: cambios });
            }

            return await collection.findOne({ _id: id });
        },
        eliminarAsignatura: async (_: unknown, args: { id: string }) => {
            const collection = getAsignaturasCollection();
            const id = new ObjectId(args.id);

            const eliminada = await collection.findOneAndDelete({ _id: id });

            // se quita la asignatura de los alumnos que la tenian
            await getAlumnosCollection().updateMany({ asignaturas: id }, { $pull: { asignaturas: id } });

            return eliminada;
        },
        matricularAlumno: async (_: unknown, args: { alumnoId: string, asignaturaId: string }) => {
            const collection = getAlumnosCollection();
            const idAsignatura = new ObjectId(args.asignaturaId);

            await checkAsignaturasExisten([idAsignatura]);

            return await collection.findOneAndUpdate(
                { _id: new ObjectId(args.alumnoId) },
                { $addToSet: { asignaturas: idAsignatura } },
                { returnDocument: "after" }
            );
        },
        desmatricularAlumno: async (_: unknown, args: { alumnoId: string, asignaturaId: string }) => {
            const collection = getAlumnosCollection();

            return await collection.findOneAndUpdate(
                { _id: new ObjectId(args.alumnoId) },
                { $pull: { asignaturas: new ObjectId(args.asignaturaId) } },
                { returnDocument: "after" }
            );
        }
    },
    AlumnoT: {
        asignaturas: async (parent: AlumnoT) => {
            const collection = getAsignaturasCollection();

            const asignaturas = await collection.find({ _id: { $in: parent.asignaturas as ObjectId[] } }).toArray();
            return asignaturas;
        }
    },
    AsignaturaT: {
        alumnos: async (parent: AsignaturaT) => {
            const collection = getAlumnosCollection();

            const alumnos = await collection.find({ asignaturas: parent._id }).toArray();
            return alumnos;
        }
    }
};
