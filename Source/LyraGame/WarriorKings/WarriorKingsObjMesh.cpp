// Loads a staged OBJ mesh at runtime.

#include "WarriorKings/WarriorKingsObjMesh.h"

#include "Components/SceneComponent.h"
#include "GameFramework/Actor.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

namespace WarriorKingsObjMesh
{
	static FString RuntimePath(const FString& FileName)
	{
		const FString Staged = FPaths::ProjectContentDir() / TEXT("WarriorKings/Runtime") / FileName;
		if (FPaths::FileExists(Staged))
		{
			return Staged;
		}
		return FString();
	}

	bool AttachObj(AActor* Owner, USceneComponent* Parent, const FString& FileName, const FLinearColor& Color, float Scale, UProceduralMeshComponent*& OutMesh)
	{
		OutMesh = nullptr;
		if (Owner == nullptr || Parent == nullptr)
		{
			return false;
		}

		const FString Path = RuntimePath(FileName);
		if (Path.IsEmpty())
		{
			return false;
		}

		TArray<FString> Lines;
		if (!FFileHelper::LoadFileToStringArray(Lines, *Path))
		{
			return false;
		}

		TArray<FVector> Positions;
		TArray<FVector> Normals;
		TArray<FVector> Vertices;
		TArray<int32> Triangles;
		TArray<FVector> VertexNormals;

		for (const FString& Line : Lines)
		{
			if (Line.StartsWith(TEXT("v ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 4)
				{
					Positions.Add(FVector(FCString::Atof(*Parts[1]), FCString::Atof(*Parts[2]), FCString::Atof(*Parts[3])) * Scale);
				}
			}
			else if (Line.StartsWith(TEXT("vn ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				if (Parts.Num() >= 4)
				{
					Normals.Add(FVector(FCString::Atof(*Parts[1]), FCString::Atof(*Parts[2]), FCString::Atof(*Parts[3])));
				}
			}
			else if (Line.StartsWith(TEXT("f ")))
			{
				TArray<FString> Parts;
				Line.ParseIntoArrayWS(Parts);
				TArray<int32> Face;
				TArray<int32> FaceNormals;
				for (int32 Index = 1; Index < Parts.Num(); ++Index)
				{
					TArray<FString> Bits;
					Parts[Index].ParseIntoArray(Bits, TEXT("/"), false);
					const int32 VertIndex = FCString::Atoi(*Bits[0]) - 1;
					Face.Add(VertIndex);
					if (Bits.Num() >= 3 && !Bits[2].IsEmpty())
					{
						FaceNormals.Add(FCString::Atoi(*Bits[2]) - 1);
					}
				}
				for (int32 Corner = 1; Corner + 1 < Face.Num(); ++Corner)
				{
					const int32 Ids[3] = { Face[0], Face[Corner], Face[Corner + 1] };
					const int32 NIds[3] = {
						FaceNormals.Num() == Face.Num() ? FaceNormals[0] : INDEX_NONE,
						FaceNormals.Num() == Face.Num() ? FaceNormals[Corner] : INDEX_NONE,
						FaceNormals.Num() == Face.Num() ? FaceNormals[Corner + 1] : INDEX_NONE
					};
					for (int32 CornerIndex = 0; CornerIndex < 3; ++CornerIndex)
					{
						if (!Positions.IsValidIndex(Ids[CornerIndex]))
						{
							continue;
						}
						Triangles.Add(Vertices.Num());
						Vertices.Add(Positions[Ids[CornerIndex]]);
						VertexNormals.Add(Normals.IsValidIndex(NIds[CornerIndex]) ? Normals[NIds[CornerIndex]] : FVector::UpVector);
					}
				}
			}
		}

		if (Vertices.Num() < 3 || Triangles.Num() < 3)
		{
			return false;
		}

		UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(Owner);
		Mesh->SetupAttachment(Parent);
		Mesh->RegisterComponent();
		Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

		TArray<FVector2D> UV;
		TArray<FLinearColor> Colors;
		TArray<FProcMeshTangent> Tangents;
		UV.Init(FVector2D::ZeroVector, Vertices.Num());
		Colors.Init(Color, Vertices.Num());
		Mesh->CreateMeshSection_LinearColor(0, Vertices, Triangles, VertexNormals, UV, Colors, Tangents, false);

		if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, Owner))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), Color);
				Mid->SetVectorParameterValue(TEXT("BaseColor"), Color);
				Mesh->SetMaterial(0, Mid);
			}
		}

		OutMesh = Mesh;
		return true;
	}
}
